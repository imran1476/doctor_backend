import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { DoctorModel } from '../models/Doctor.js';
import { PatientModel } from '../models/Patient.js';

const router = Router();
router.use(requireAuth);

const doctorSchema = z.object({
  name: z.string().trim().min(2, 'Doctor name is required').max(100),
  specialization: z.string().trim().min(2, 'Specialization is required').max(80),
  hospital: z.string().trim().min(2, 'Hospital name is required').max(120),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  joined_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Joined date must be YYYY-MM-DD').optional(),
});

const patientUnderDoctorSchema = z.object({
  name: z.string().trim().min(2, 'Patient name is required').max(100),
  age: z.coerce.number().int().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  condition: z.string().trim().min(2, 'Medical condition is required').max(100),
  status: z.enum(['Active', 'Follow-Up', 'Recovered', 'Critical']).default('Active'),
  visit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Visit date must be YYYY-MM-DD').optional(),
  notes: z.string().trim().max(500).optional().default(''),
});

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

function serializeDoctor(doc: {
  _id: unknown;
  name: string;
  specialization: string;
  hospital: string;
  phone: string;
  email: string;
  joinedDate: string;
  createdAt?: Date;
  patient_count?: number;
}) {
  return {
    id: String(doc._id),
    name: doc.name,
    specialization: doc.specialization,
    hospital: doc.hospital,
    phone: doc.phone,
    email: doc.email,
    joined_date: doc.joinedDate,
    created_at: doc.createdAt ? new Date(doc.createdAt).toISOString() : '',
    patient_count: doc.patient_count ?? 0,
  };
}

router.get('/', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const specialization = typeof req.query.specialization === 'string' ? req.query.specialization.trim() : '';
    const hospital = typeof req.query.hospital === 'string' ? req.query.hospital.trim() : '';
    const startDate = isValidIsoDate(req.query.startDate) ? req.query.startDate.trim() : '';
    const endDate = isValidIsoDate(req.query.endDate) ? req.query.endDate.trim() : '';

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit ?? '8'), 10) || 8));
    const skip = (page - 1) * limit;

    const sortByRaw = typeof req.query.sortBy === 'string' ? req.query.sortBy : 'joined_date';
    const sortDir = req.query.sortOrder === 'asc' ? 1 : -1;
    const sortMap: Record<string, string> = {
      name: 'name',
      specialization: 'specialization',
      hospital: 'hospital',
      joined_date: 'joinedDate',
      patient_count: 'patient_count',
    };
    const sortField = sortMap[sortByRaw] || 'joinedDate';

    const match: Record<string, unknown> = {};
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      match.$or = [
        { name: regex },
        { specialization: regex },
        { hospital: regex },
        { email: regex },
        { phone: regex },
      ];
    }
    if (specialization) match.specialization = specialization;
    if (hospital) match.hospital = hospital;
    if (startDate || endDate) {
      const dateQuery: Record<string, string> = {};
      if (startDate) dateQuery.$gte = startDate;
      if (endDate) dateQuery.$lte = endDate;
      match.joinedDate = dateQuery;
    }

    // Patient counts are resolved with a cheap indexed $count sub-pipeline.
    // Unless the user sorts by patient_count we sort + paginate FIRST and only
    // join the (at most `limit`) doctors on the current page.
    const patientCountStages: mongoose.PipelineStage[] = [
      {
        $lookup: {
          from: 'patients',
          localField: '_id',
          foreignField: 'doctorId',
          pipeline: [{ $count: 'n' }],
          as: 'pc',
        },
      },
      { $addFields: { patient_count: { $ifNull: [{ $arrayElemAt: ['$pc.n', 0] }, 0] } } },
      { $project: { pc: 0 } },
    ];

    const sortStage: mongoose.PipelineStage = { $sort: { [sortField]: sortDir, _id: -1 } };
    const pipeline: mongoose.PipelineStage[] =
      sortField === 'patient_count'
        ? [{ $match: match }, ...patientCountStages, sortStage, { $skip: skip }, { $limit: limit }]
        : [{ $match: match }, sortStage, { $skip: skip }, { $limit: limit }, ...patientCountStages];

    const [total, aggregated, specializations, hospitals] = await Promise.all([
      DoctorModel.countDocuments(match),
      DoctorModel.aggregate(pipeline),
      DoctorModel.distinct('specialization'),
      DoctorModel.distinct('hospital'),
    ]);

    res.json({
      data: aggregated.map(serializeDoctor),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      filters: {
        specializations: (specializations as string[]).sort(),
        hospitals: (hospitals as string[]).sort(),
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to fetch doctors.' });
  }
});

router.post('/', async (req, res) => {
  const parsed = doctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid doctor payload' });
    return;
  }

  const { name, specialization, hospital, phone, email, joined_date } = parsed.data;

  try {
    const existing = await DoctorModel.findOne({ email });
    if (existing) {
      res.status(409).json({ error: 'A doctor with this email already exists.' });
      return;
    }

    const created = await DoctorModel.create({
      name,
      specialization,
      hospital,
      phone,
      email,
      joinedDate: joined_date || new Date().toISOString().slice(0, 10),
    });

    res.status(201).json({ data: serializeDoctor(created) });
  } catch {
    res.status(500).json({ error: 'Unable to create doctor.' });
  }
});

router.put('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid doctor ID' });
    return;
  }

  const parsed = doctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid doctor payload' });
    return;
  }

  try {
    const existing = await DoctorModel.findById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Doctor not found' });
      return;
    }

    const { name, specialization, hospital, phone, email, joined_date } = parsed.data;
    const duplicate = await DoctorModel.findOne({ email, _id: { $ne: existing._id } });
    if (duplicate) {
      res.status(409).json({ error: 'Another doctor already uses this email.' });
      return;
    }

    existing.name = name;
    existing.specialization = specialization;
    existing.hospital = hospital;
    existing.phone = phone;
    existing.email = email;
    existing.joinedDate = joined_date || existing.joinedDate;
    await existing.save();

    const patientCount = await PatientModel.countDocuments({ doctorId: existing._id });
    res.json({
      data: serializeDoctor({
        ...existing.toObject(),
        patient_count: patientCount,
      }),
    });
  } catch {
    res.status(500).json({ error: 'Unable to update doctor.' });
  }
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid doctor ID' });
    return;
  }

  try {
    const deleted = await DoctorModel.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Doctor not found' });
      return;
    }

    await PatientModel.deleteMany({ doctorId: deleted._id });
    res.json({ deleted: true, id: req.params.id });
  } catch {
    res.status(500).json({ error: 'Unable to delete doctor.' });
  }
});

router.get('/:id/patients', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid doctor ID' });
    return;
  }

  try {
    const doctor = await DoctorModel.findById(req.params.id);
    if (!doctor) {
      res.status(404).json({ error: 'Doctor not found' });
      return;
    }

    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const filter: Record<string, unknown> = { doctorId: doctor._id };
    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      filter.$or = [{ name: regex }, { condition: regex }, { phone: regex }, { email: regex }];
    }

    const patients = await PatientModel.find(filter).sort({ visitDate: -1, _id: -1 });
    res.json({
      doctor: serializeDoctor({ ...doctor.toObject(), patient_count: patients.length }),
      patients: patients.map((p) => ({
        id: String(p._id),
        doctor_id: String(p.doctorId),
        name: p.name,
        age: p.age,
        gender: p.gender,
        phone: p.phone,
        email: p.email,
        condition: p.condition,
        status: p.status,
        visit_date: p.visitDate,
        notes: p.notes,
        created_at: p.createdAt.toISOString(),
      })),
    });
  } catch {
    res.status(500).json({ error: 'Unable to load doctor patients.' });
  }
});

router.post('/:id/patients', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid doctor ID' });
    return;
  }

  const parsed = patientUnderDoctorSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid patient payload' });
    return;
  }

  try {
    const doctor = await DoctorModel.findById(req.params.id);
    if (!doctor) {
      res.status(404).json({ error: 'Doctor not found' });
      return;
    }

    const { name, age, gender, phone, email, condition, status, visit_date, notes } = parsed.data;
    const created = await PatientModel.create({
      doctorId: doctor._id,
      name,
      age,
      gender,
      phone,
      email,
      condition,
      status,
      visitDate: visit_date || new Date().toISOString().slice(0, 10),
      notes: notes || '',
    });

    res.status(201).json({
      data: {
        id: String(created._id),
        doctor_id: String(created.doctorId),
        name: created.name,
        age: created.age,
        gender: created.gender,
        phone: created.phone,
        email: created.email,
        condition: created.condition,
        status: created.status,
        visit_date: created.visitDate,
        notes: created.notes,
        created_at: created.createdAt.toISOString(),
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to assign patient to doctor.' });
  }
});

router.delete('/:doctorId/patients/:patientId', async (req, res) => {
  if (
    !mongoose.Types.ObjectId.isValid(req.params.doctorId) ||
    !mongoose.Types.ObjectId.isValid(req.params.patientId)
  ) {
    res.status(400).json({ error: 'Invalid doctor or patient ID' });
    return;
  }

  try {
    const deleted = await PatientModel.findOneAndDelete({
      _id: req.params.patientId,
      doctorId: req.params.doctorId,
    });
    if (!deleted) {
      res.status(404).json({ error: 'Patient record not found under this doctor' });
      return;
    }

    res.json({ deleted: true, id: req.params.patientId });
  } catch {
    res.status(500).json({ error: 'Unable to remove patient from doctor.' });
  }
});

export default router;
