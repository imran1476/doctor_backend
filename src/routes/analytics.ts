import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import { DoctorModel } from '../models/Doctor.js';
import { PatientModel } from '../models/Patient.js';

const router = Router();
router.use(requireAuth);

function isValidIsoDate(val: unknown): val is string {
  return typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val.trim());
}

router.get('/', async (req, res) => {
  try {
    const startDate = isValidIsoDate(req.query.startDate) ? req.query.startDate.trim() : '';
    const endDate = isValidIsoDate(req.query.endDate) ? req.query.endDate.trim() : '';

    const patientDateMatch: Record<string, unknown> = {};
    if (startDate || endDate) {
      const range: Record<string, string> = {};
      if (startDate) range.$gte = startDate;
      if (endDate) range.$lte = endDate;
      patientDateMatch.visitDate = range;
    }

    const doctorDateMatch: Record<string, unknown> = {};
    if (startDate || endDate) {
      const range: Record<string, string> = {};
      if (startDate) range.$gte = startDate;
      if (endDate) range.$lte = endDate;
      doctorDateMatch.joinedDate = range;
    }

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setUTCHours(12, 0, 0, 0);
    sevenDaysAgo.setUTCDate(sevenDaysAgo.getUTCDate() - 7);
    const sevenDaysIso = sevenDaysAgo.toISOString().slice(0, 10);

    const [
      totalDoctors,
      totalPatients,
      activePatients,
      recentAdmissions7d,
      patientsPerDoctor,
      patientsByDate,
      doctorsByDate,
      byCondition,
      doctorsBySpecialization,
      patientsBySpecialization,
      byStatus,
    ] = await Promise.all([
      DoctorModel.countDocuments(doctorDateMatch),
      PatientModel.countDocuments(patientDateMatch),
      PatientModel.countDocuments({
        ...patientDateMatch,
        status: { $in: ['Active', 'Critical'] },
      }),
      PatientModel.countDocuments({ visitDate: { $gte: sevenDaysIso } }),
      // Group on the indexed patients side first, then join only the top-10 doctors.
      PatientModel.aggregate([
        { $match: patientDateMatch },
        { $group: { _id: '$doctorId', patientCount: { $sum: 1 } } },
        { $sort: { patientCount: -1, _id: 1 } },
        { $limit: 10 },
        { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doctor' } },
        { $unwind: '$doctor' },
        {
          $project: {
            _id: 0,
            doctorId: { $toString: '$_id' },
            name: '$doctor.name',
            specialization: '$doctor.specialization',
            hospital: '$doctor.hospital',
            patientCount: 1,
          },
        },
      ]),
      PatientModel.aggregate([
        { $match: patientDateMatch },
        { $group: { _id: '$visitDate', patients: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      DoctorModel.aggregate([
        { $match: doctorDateMatch },
        { $group: { _id: '$joinedDate', doctors: { $sum: 1 } } },
        { $sort: { _id: 1 } },
      ]),
      PatientModel.aggregate([
        { $match: patientDateMatch },
        { $group: { _id: '$condition', count: { $sum: 1 } } },
        { $project: { _id: 0, condition: '$_id', count: 1 } },
        { $sort: { count: -1 } },
        { $limit: 8 },
      ]),
      // Doctors per specialization (single indexed group) + patients per specialization.
      // The two small result sets are merged in JS below.
      DoctorModel.aggregate([
        { $group: { _id: '$specialization', doctors: { $sum: 1 } } },
      ]),
      PatientModel.aggregate([
        { $match: patientDateMatch },
        { $group: { _id: '$doctorId', n: { $sum: 1 } } },
        { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doctor' } },
        { $unwind: '$doctor' },
        { $group: { _id: '$doctor.specialization', patients: { $sum: '$n' } } },
      ]),
      PatientModel.aggregate([
        { $match: patientDateMatch },
        { $group: { _id: '$status', count: { $sum: 1 } } },
        { $project: { _id: 0, status: '$_id', count: 1 } },
        { $sort: { count: -1 } },
      ]),
    ]);

    const dateMap = new Map<string, { date: string; patients: number; doctors: number }>();
    for (const row of patientsByDate as { _id: string; patients: number }[]) {
      dateMap.set(row._id, { date: row._id, patients: row.patients, doctors: 0 });
    }
    for (const row of doctorsByDate as { _id: string; doctors: number }[]) {
      const existing = dateMap.get(row._id);
      if (existing) {
        existing.doctors = row.doctors;
      } else {
        dateMap.set(row._id, { date: row._id, patients: 0, doctors: row.doctors });
      }
    }
    const dateStats = Array.from(dateMap.values()).sort((a, b) => a.date.localeCompare(b.date));

    const specMap = new Map<string, { specialization: string; doctors: number; patients: number }>();
    for (const row of doctorsBySpecialization as { _id: string; doctors: number }[]) {
      specMap.set(row._id, { specialization: row._id, doctors: row.doctors, patients: 0 });
    }
    for (const row of patientsBySpecialization as { _id: string; patients: number }[]) {
      const existing = specMap.get(row._id);
      if (existing) existing.patients = row.patients;
    }
    const bySpecialization = Array.from(specMap.values()).sort(
      (a, b) => b.patients - a.patients || b.doctors - a.doctors
    );

    const avgPatientsPerDoctor =
      totalDoctors > 0 ? Number((totalPatients / totalDoctors).toFixed(1)) : 0;

    res.json({
      summary: {
        totalDoctors,
        totalPatients,
        activePatients,
        avgPatientsPerDoctor,
        recentAdmissions7d,
      },
      patientsPerDoctor,
      dateStats,
      byCondition,
      bySpecialization,
      byStatus,
    });
  } catch {
    res.status(500).json({ error: 'Unable to aggregate analytics data.' });
  }
});

export default router;
