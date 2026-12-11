import mongoose, { type Document, Schema } from 'mongoose';

export interface IDoctor extends Document {
  name: string;
  specialization: string;
  hospital: string;
  phone: string;
  email: string;
  joinedDate: string;
  createdAt: Date;
  updatedAt: Date;
}

const doctorSchema = new Schema<IDoctor>(
  {
    name: { type: String, required: true, trim: true },
    specialization: { type: String, required: true, trim: true },
    hospital: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    joinedDate: { type: String, required: true },
  },
  { timestamps: true }
);

// Performance indexes for searching, filtering, and sorting
doctorSchema.index({ name: 1 });
doctorSchema.index({ specialization: 1 });
doctorSchema.index({ hospital: 1 });
doctorSchema.index({ joinedDate: -1 });
doctorSchema.index({ specialization: 1, hospital: 1, joinedDate: -1 });

export const DoctorModel = mongoose.model<IDoctor>('Doctor', doctorSchema);
