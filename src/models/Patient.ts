import mongoose, { type Document, Schema, type Types } from 'mongoose';

export type PatientStatus = 'Active' | 'Follow-Up' | 'Recovered' | 'Critical';
export type PatientGender = 'Male' | 'Female' | 'Other';

export interface IPatient extends Document {
  doctorId: Types.ObjectId;
  name: string;
  age: number;
  gender: PatientGender;
  phone: string;
  email: string;
  condition: string;
  status: PatientStatus;
  visitDate: string;
  notes: string;
  createdAt: Date;
  updatedAt: Date;
}

const patientSchema = new Schema<IPatient>(
  {
    doctorId: { type: Schema.Types.ObjectId, ref: 'Doctor', required: true },
    name: { type: String, required: true, trim: true },
    age: { type: Number, required: true, min: 0, max: 130 },
    gender: { type: String, enum: ['Male', 'Female', 'Other'], required: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    condition: { type: String, required: true, trim: true },
    status: {
      type: String,
      enum: ['Active', 'Follow-Up', 'Recovered', 'Critical'],
      default: 'Active',
    },
    visitDate: { type: String, required: true },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true }
);

// Performance indexes for doctor-patient lookup, filtering, and date sorting
patientSchema.index({ doctorId: 1, visitDate: -1 });
patientSchema.index({ condition: 1 });
patientSchema.index({ status: 1 });
patientSchema.index({ visitDate: -1 });
patientSchema.index({ name: 1 });
patientSchema.index({ status: 1, visitDate: -1 });
patientSchema.index({ condition: 1, visitDate: -1 });

export const PatientModel = mongoose.model<IPatient>('Patient', patientSchema);
