import mongoose from 'mongoose';
import { DoctorModel } from '../models/Doctor.js';
import { PatientModel } from '../models/Patient.js';

function daysAgoIso(daysAgo: number): string {
  const date = new Date();
  date.setUTCHours(12, 0, 0, 0);
  date.setUTCDate(date.getUTCDate() - daysAgo);
  return date.toISOString().slice(0, 10);
}

export async function connectDatabase(): Promise<void> {
  const uri = process.env.MONGODB_URI?.trim();
  if (!uri) {
    throw new Error('MONGODB_URI environment variable is required to start the backend server.');
  }

  await mongoose.connect(uri);
  await seedClinicalDataIfEmpty();
}

async function seedClinicalDataIfEmpty(): Promise<void> {
  const count = await DoctorModel.countDocuments();
  if (count > 0) return;

  const doctorsSeed = [
    { name: 'Dr. Farhana Rahman', specialization: 'Cardiology', hospital: 'Square Specialty Hospital', phone: '+880 1711-240101', email: 'farhana.rahman@careclinic.org', joinedDate: daysAgoIso(28) },
    { name: 'Dr. Mahmudul Hasan', specialization: 'Neurology', hospital: 'Evercare Medical Center', phone: '+880 1711-240102', email: 'mahmudul.hasan@careclinic.org', joinedDate: daysAgoIso(26) },
    { name: 'Dr. Nusrat Jahan', specialization: 'Pediatrics', hospital: 'United Health Institute', phone: '+880 1711-240103', email: 'nusrat.jahan@careclinic.org', joinedDate: daysAgoIso(24) },
    { name: 'Dr. Tanvir Ahmed', specialization: 'Orthopedics', hospital: 'Dhaka Central Hospital', phone: '+880 1711-240104', email: 'tanvir.ahmed@careclinic.org', joinedDate: daysAgoIso(21) },
    { name: 'Dr. Samira Chowdhury', specialization: 'Internal Medicine', hospital: 'Care Guide Medical Clinic', phone: '+880 1711-240105', email: 'samira.chowdhury@careclinic.org', joinedDate: daysAgoIso(19) },
    { name: 'Dr. Arifur Islam', specialization: 'Dermatology', hospital: 'Labaid Specialized Hospital', phone: '+880 1711-240106', email: 'arifur.islam@careclinic.org', joinedDate: daysAgoIso(16) },
    { name: 'Dr. Meher Afroz', specialization: 'Cardiology', hospital: 'United Health Institute', phone: '+880 1711-240107', email: 'meher.afroz@careclinic.org', joinedDate: daysAgoIso(14) },
    { name: 'Dr. Kamrul Hossain', specialization: 'Oncology', hospital: 'Evercare Medical Center', phone: '+880 1711-240108', email: 'kamrul.hossain@careclinic.org', joinedDate: daysAgoIso(12) },
    { name: 'Dr. Tahmina Akter', specialization: 'Pediatrics', hospital: 'Care Guide Medical Clinic', phone: '+880 1711-240109', email: 'tahmina.akter@careclinic.org', joinedDate: daysAgoIso(10) },
    { name: 'Dr. Rafiqul Alam', specialization: 'Internal Medicine', hospital: 'Square Specialty Hospital', phone: '+880 1711-240110', email: 'rafiqul.alam@careclinic.org', joinedDate: daysAgoIso(8) },
    { name: 'Dr. Sabina Yasmin', specialization: 'Neurology', hospital: 'Dhaka Central Hospital', phone: '+880 1711-240111', email: 'sabina.yasmin@careclinic.org', joinedDate: daysAgoIso(6) },
    { name: 'Dr. Ziaur Karim', specialization: 'Orthopedics', hospital: 'Labaid Specialized Hospital', phone: '+880 1711-240112', email: 'ziaur.karim@careclinic.org', joinedDate: daysAgoIso(3) },
  ];

  const createdDoctors = await DoctorModel.insertMany(doctorsSeed);

  const patientsSeed = [
    { docIdx: 0, name: 'Amina Begum', age: 58, gender: 'Female', phone: '+880 1812-301101', email: 'amina.b@mail.com', condition: 'Hypertension', status: 'Active', daysAgo: 25, notes: 'Scheduled bi-weekly BP monitoring and ACE inhibitor review.' },
    { docIdx: 0, name: 'Rezaul Karim', age: 64, gender: 'Male', phone: '+880 1812-301102', email: 'rezaul.k@mail.com', condition: 'Coronary Artery Disease', status: 'Follow-Up', daysAgo: 22, notes: 'Post-angiography lipid panel review scheduled.' },
    { docIdx: 0, name: 'Selina Parvin', age: 51, gender: 'Female', phone: '+880 1812-301103', email: 'selina.p@mail.com', condition: 'Arrhythmia', status: 'Active', daysAgo: 15, notes: '24-hour Holter monitor results evaluated.' },
    { docIdx: 0, name: 'Tariqul Islam', age: 67, gender: 'Male', phone: '+880 1812-301104', email: 'tariqul.i@mail.com', condition: 'Hypertension', status: 'Recovered', daysAgo: 8, notes: 'Blood pressure stabilized within target range.' },
    { docIdx: 0, name: 'Nadia Sultana', age: 45, gender: 'Female', phone: '+880 1812-301105', email: 'nadia.s@mail.com', condition: 'Arrhythmia', status: 'Critical', daysAgo: 2, notes: 'Admitted for telemetry observation and beta-blocker titration.' },
    { docIdx: 1, name: 'Habibur Rahman', age: 49, gender: 'Male', phone: '+880 1812-301106', email: 'habibur.r@mail.com', condition: 'Migraine Disorder', status: 'Active', daysAgo: 23, notes: 'Preventive therapy initiated; headache diary requested.' },
    { docIdx: 1, name: 'Roksana Khatun', age: 62, gender: 'Female', phone: '+880 1812-301107', email: 'roksana.k@mail.com', condition: 'Peripheral Neuropathy', status: 'Follow-Up', daysAgo: 18, notes: 'Nerve conduction study completed; glycemic control check.' },
    { docIdx: 1, name: 'Mizanur Chowdhury', age: 71, gender: 'Male', phone: '+880 1812-301108', email: 'mizanur.c@mail.com', condition: 'Post-Stroke Rehab', status: 'Active', daysAgo: 10, notes: 'Motor physiotherapy progressing steadily.' },
    { docIdx: 1, name: 'Farida Akter', age: 38, gender: 'Female', phone: '+880 1812-301109', email: 'farida.a@mail.com', condition: 'Migraine Disorder', status: 'Recovered', daysAgo: 5, notes: 'Symptom frequency reduced below 1 episode/month.' },
    { docIdx: 2, name: 'Ayaan Hossain', age: 7, gender: 'Male', phone: '+880 1812-301110', email: 'parent.ayaan@mail.com', condition: 'Pediatric Asthma', status: 'Active', daysAgo: 21, notes: 'Spacer technique verified with parents.' },
    { docIdx: 2, name: 'Zara Tasnim', age: 5, gender: 'Female', phone: '+880 1812-301111', email: 'parent.zara@mail.com', condition: 'Seasonal Bronchitis', status: 'Recovered', daysAgo: 14, notes: 'Chest auscultation clear on follow-up.' },
    { docIdx: 2, name: 'Rayhan Siddiqui', age: 9, gender: 'Male', phone: '+880 1812-301112', email: 'parent.rayhan@mail.com', condition: 'Pediatric Asthma', status: 'Follow-Up', daysAgo: 6, notes: 'Peak flow diary tracking continued.' },
    { docIdx: 2, name: 'Maliha Nawar', age: 4, gender: 'Female', phone: '+880 1812-301113', email: 'parent.maliha@mail.com', condition: 'Viral Fever', status: 'Recovered', daysAgo: 3, notes: 'Hydration and temperature normalized.' },
    { docIdx: 3, name: 'Shafiqul Alam', age: 54, gender: 'Male', phone: '+880 1812-301114', email: 'shafiqul.a@mail.com', condition: 'Osteoarthritis', status: 'Active', daysAgo: 20, notes: 'Quadriceps strengthening regimen prescribed.' },
    { docIdx: 3, name: 'Hasina Banu', age: 61, gender: 'Female', phone: '+880 1812-301115', email: 'hasina.b@mail.com', condition: 'Lumbar Disc Herniation', status: 'Follow-Up', daysAgo: 12, notes: 'MRI review indicates conservative physical therapy.' },
    { docIdx: 3, name: 'Imtiaz Kabir', age: 33, gender: 'Male', phone: '+880 1812-301116', email: 'imtiaz.k@mail.com', condition: 'ACL Tear Recovery', status: 'Active', daysAgo: 4, notes: 'Week 6 post-op range of motion assessment.' },
    { docIdx: 4, name: 'Nasreen Sultana', age: 46, gender: 'Female', phone: '+880 1812-301117', email: 'nasreen.s@mail.com', condition: 'Type 2 Diabetes', status: 'Active', daysAgo: 24, notes: 'HbA1c target review and dietary counseling.' },
    { docIdx: 4, name: 'Golam Mostafa', age: 57, gender: 'Male', phone: '+880 1812-301118', email: 'golam.m@mail.com', condition: 'Hypothyroidism', status: 'Follow-Up', daysAgo: 17, notes: 'TSH recheck in 6 weeks after dosage adjustment.' },
    { docIdx: 4, name: 'Jannatul Ferdous', age: 39, gender: 'Female', phone: '+880 1812-301119', email: 'jannatul.f@mail.com', condition: 'Type 2 Diabetes', status: 'Active', daysAgo: 9, notes: 'Continuous glucose trends stable.' },
    { docIdx: 4, name: 'Anwarul Haque', age: 63, gender: 'Male', phone: '+880 1812-301120', email: 'anwarul.h@mail.com', condition: 'Hypertension', status: 'Follow-Up', daysAgo: 1, notes: 'Renal function panel ordered.' },
    { docIdx: 5, name: 'Tania Afrin', age: 29, gender: 'Female', phone: '+880 1812-301121', email: 'tania.a@mail.com', condition: 'Atopic Dermatitis', status: 'Recovered', daysAgo: 16, notes: 'Topical barrier regimen cleared flare-up.' },
    { docIdx: 5, name: 'Sajjad Hossain', age: 34, gender: 'Male', phone: '+880 1812-301122', email: 'sajjad.h@mail.com', condition: 'Psoriasis', status: 'Active', daysAgo: 7, notes: 'Phototherapy session #4 completed.' },
    { docIdx: 6, name: 'Kazi Ashraful', age: 66, gender: 'Male', phone: '+880 1812-301123', email: 'kazi.a@mail.com', condition: 'Coronary Artery Disease', status: 'Critical', daysAgo: 11, notes: 'Elevated troponin evaluated; CCU follow-up active.' },
    { docIdx: 6, name: 'Shirin Akhter', age: 55, gender: 'Female', phone: '+880 1812-301124', email: 'shirin.a@mail.com', condition: 'Hypertension', status: 'Active', daysAgo: 5, notes: 'Echocardiogram ejection fraction 60%.' },
    { docIdx: 6, name: 'Bashir Uddin', age: 59, gender: 'Male', phone: '+880 1812-301125', email: 'bashir.u@mail.com', condition: 'Arrhythmia', status: 'Follow-Up', daysAgo: 2, notes: 'Anticoagulation INR check completed.' },
    { docIdx: 7, name: 'Laila Arjumand', age: 52, gender: 'Female', phone: '+880 1812-301126', email: 'laila.a@mail.com', condition: 'Hematologic Monitoring', status: 'Active', daysAgo: 13, notes: 'Cycle 3 infusion tolerated well.' },
    { docIdx: 7, name: 'Delwar Hossain', age: 68, gender: 'Male', phone: '+880 1812-301127', email: 'delwar.h@mail.com', condition: 'Oncology Follow-Up', status: 'Follow-Up', daysAgo: 4, notes: 'PET-CT staging review next Tuesday.' },
    { docIdx: 8, name: 'Nafisa Tabassum', age: 6, gender: 'Female', phone: '+880 1812-301128', email: 'parent.nafisa@mail.com', condition: 'Seasonal Bronchitis', status: 'Active', daysAgo: 9, notes: 'Nebulizer schedule tapering.' },
    { docIdx: 8, name: 'Ibrahim Khalil', age: 8, gender: 'Male', phone: '+880 1812-301129', email: 'parent.ibrahim@mail.com', condition: 'Viral Fever', status: 'Recovered', daysAgo: 1, notes: 'Returned to normal activity.' },
    { docIdx: 9, name: 'Monirul Islam', age: 48, gender: 'Male', phone: '+880 1812-301130', email: 'monirul.i@mail.com', condition: 'Type 2 Diabetes', status: 'Active', daysAgo: 7, notes: 'Metformin + SGLT2 inhibitor protocol.' },
    { docIdx: 9, name: 'Sultana Razia', age: 53, gender: 'Female', phone: '+880 1812-301131', email: 'sultana.r@mail.com', condition: 'Hypothyroidism', status: 'Recovered', daysAgo: 3, notes: 'Euthyroid state confirmed.' },
    { docIdx: 10, name: 'Faisal Mahmud', age: 41, gender: 'Male', phone: '+880 1812-301132', email: 'faisal.m@mail.com', condition: 'Migraine Disorder', status: 'Active', daysAgo: 6, notes: 'Neurological exam normal.' },
    { docIdx: 10, name: 'Rasheda Khatun', age: 60, gender: 'Female', phone: '+880 1812-301133', email: 'rasheda.k@mail.com', condition: 'Post-Stroke Rehab', status: 'Follow-Up', daysAgo: 2, notes: 'Speech therapy milestones achieved.' },
    { docIdx: 11, name: 'Ashikur Rahman', age: 36, gender: 'Male', phone: '+880 1812-301134', email: 'ashikur.r@mail.com', condition: 'ACL Tear Recovery', status: 'Active', daysAgo: 2, notes: 'Gait training initiated without brace.' },
    { docIdx: 11, name: 'Morsheda Begum', age: 65, gender: 'Female', phone: '+880 1812-301135', email: 'morsheda.b@mail.com', condition: 'Osteoarthritis', status: 'Follow-Up', daysAgo: 0, notes: 'Intra-articular assessment scheduled.' },
  ];

  await PatientModel.insertMany(
    patientsSeed.map((p) => ({
      doctorId: createdDoctors[p.docIdx]._id,
      name: p.name,
      age: p.age,
      gender: p.gender,
      phone: p.phone,
      email: p.email,
      condition: p.condition,
      status: p.status,
      visitDate: daysAgoIso(p.daysAgo),
      notes: p.notes,
    }))
  );
}
