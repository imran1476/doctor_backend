import { Router } from 'express';
import mongoose from 'mongoose';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { DoctorModel } from '../models/Doctor.js';
import { PatientModel } from '../models/Patient.js';

const router = Router();
router.use(requireAuth);

const PATIENT_STATUSES = ['Active', 'Follow-Up', 'Recovered', 'Critical'] as const;

const patientSchema = z.object({
  doctor_id: z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Assigned doctor is required'),
  name: z.string().trim().min(2, 'Patient name is required').max(100),
  age: z.coerce.number().int().min(0).max(130),
  gender: z.enum(['Male', 'Female', 'Other']),
  phone: z.string().trim().min(6, 'Phone number is required').max(30),
  email: z.string().trim().email('Valid email address is required').toLowerCase(),
  condition: z.string().trim().min(2, 'Medical condition is required').max(100),
  status: z.enum(PATIENT_STATUSES).default('Active'),
  visit_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Visit date must be YYYY-MM-DD').optional(),
  notes: z.string().trim().max(500).optional().default(''),
});

interface LeanPatient {
  _id: unknown;
  doctorId: unknown;
  name: string;
  age: number;
  gender: string;
  phone: string;
  email: string;
  condition: string;
  status: string;
  visitDate: string;
  notes: string;
  createdAt: Date;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

router.get('/', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim() : '';
    const condition = typeof req.query.condition === 'string' ? req.query.condition.trim() : '';
    const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
    const doctorId = typeof req.query.doctorId === 'string' ? req.query.doctorId.trim() : '';
    const startDate = isValidIsoDate(req.query.startDate) ? req.query.startDate.trim() : '';
    const endDate = isValidIsoDate(req.query.endDate) ? req.query.endDate.trim() : '';

    const page = Math.max(1, Number.parseInt(String(req.query.page ?? '1'), 10) || 1);
    const limit = Math.min(50, Math.max(1, Number.parseInt(String(req.query.limit ?? '10'), 10) || 10));
    const skip = (page - 1) * limit;

    const matchStage: Record<string, unknown> = {};
    if (condition) matchStage.condition = condition;
    if (status) matchStage.status = status;
    if (doctorId && mongoose.Types.ObjectId.isValid(doctorId)) {
      matchStage.doctorId = new mongoose.Types.ObjectId(doctorId);
    }
    if (startDate || endDate) {
      const dateQuery: Record<string, string> = {};
      if (startDate) dateQuery.$gte = startDate;
      if (endDate) dateQuery.$lte = endDate;
      matchStage.visitDate = dateQuery;
    }

    if (search) {
      const regex = new RegExp(escapeRegex(search), 'i');
      // Searching by doctor name: resolve matching doctor ids first (tiny collection)
      // so the patients query stays a single indexed find() with no $lookup/$unwind.
      const matchingDoctorIds = await DoctorModel.distinct('_id', { name: regex });
      const orClauses: Record<string, unknown>[] = [
        { name: regex },
        { condition: regex },
        { phone: regex },
        { email: regex },
      ];
      if (matchingDoctorIds.length > 0) orClauses.push({ doctorId: { $in: matchingDoctorIds } });
      matchStage.$or = orClauses;
    }

    const [total, pageRows, conditions, doctors] = await Promise.all([
      PatientModel.countDocuments(matchStage),
      PatientModel.find(matchStage)
        .sort({ visitDate: -1, _id: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      PatientModel.distinct('condition'),
      DoctorModel.find({}, { name: 1, specialization: 1, hospital: 1 }).sort({ name: 1 }).lean(),
    ]);

    const doctorById = new Map(doctors.map((d) => [String(d._id), d] as const));
    const rows = (pageRows as unknown as LeanPatient[]).map((p) => {
      const doc = doctorById.get(String(p.doctorId));
      return {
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
        created_at: new Date(p.createdAt).toISOString(),
        doctor_name: doc?.name ?? 'Unassigned',
        doctor_specialization: doc?.specialization ?? '',
        doctor_hospital: doc?.hospital ?? '',
      };
    });

    res.json({
      data: rows,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
      filters: {
        conditions: (conditions as string[]).sort(),
        statuses: PATIENT_STATUSES,
        doctors: doctors.map((d) => ({
          id: String(d._id),
          name: d.name,
          specialization: d.specialization,
          hospital: d.hospital,
        })),
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to fetch patients.' });
  }
});

router.post('/', async (req, res) => {
  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid patient payload' });
    return;
  }

  const { doctor_id, name, age, gender, phone, email, condition, status, visit_date, notes } = parsed.data;

  try {
    const doctor = await DoctorModel.findById(doctor_id);
    if (!doctor) {
      res.status(404).json({ error: 'Selected doctor does not exist.' });
      return;
    }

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
        doctor_name: doctor.name,
        doctor_specialization: doctor.specialization,
        doctor_hospital: doctor.hospital,
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to create patient.' });
  }
});

router.put('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid patient ID' });
    return;
  }

  const parsed = patientSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid patient payload' });
    return;
  }

  const { doctor_id, name, age, gender, phone, email, condition, status, visit_date, notes } = parsed.data;

  try {
    const [existing, doctor] = await Promise.all([
      PatientModel.findById(req.params.id),
      DoctorModel.findById(doctor_id),
    ]);

    if (!existing) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }
    if (!doctor) {
      res.status(404).json({ error: 'Assigned doctor does not exist.' });
      return;
    }

    existing.doctorId = doctor._id;
    existing.name = name;
    existing.age = age;
    existing.gender = gender;
    existing.phone = phone;
    existing.email = email;
    existing.condition = condition;
    existing.status = status;
    existing.visitDate = visit_date || existing.visitDate;
    existing.notes = notes || '';
    await existing.save();

    res.json({
      data: {
        id: String(existing._id),
        doctor_id: String(existing.doctorId),
        name: existing.name,
        age: existing.age,
        gender: existing.gender,
        phone: existing.phone,
        email: existing.email,
        condition: existing.condition,
        status: existing.status,
        visit_date: existing.visitDate,
        notes: existing.notes,
        created_at: existing.createdAt.toISOString(),
        doctor_name: doctor.name,
        doctor_specialization: doctor.specialization,
        doctor_hospital: doctor.hospital,
      },
    });
  } catch {
    res.status(500).json({ error: 'Unable to update patient.' });
  }
});

router.delete('/:id', async (req, res) => {
  if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
    res.status(400).json({ error: 'Invalid patient ID' });
    return;
  }

  try {
    const deleted = await PatientModel.findByIdAndDelete(req.params.id);
    if (!deleted) {
      res.status(404).json({ error: 'Patient not found' });
      return;
    }

    res.json({ deleted: true, id: req.params.id });
  } catch {
    res.status(500).json({ error: 'Unable to delete patient.' });
  }
});

export default router;
