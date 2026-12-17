import mongoose from 'mongoose';
import { tenantGuard } from './plugins/tenantGuard.js';

const { Schema } = mongoose;
const schoolIdField = { type: Schema.Types.ObjectId, ref: 'School', required: true, immutable: true };

const vehicleSchema = new Schema(
  {
    schoolId: schoolIdField,
    vehicleCode: { type: String, required: true, immutable: true },
    registrationNumber: { type: String, required: true, trim: true },
    model: String,
    capacity: { type: Number, min: 1, default: 40 },
    driverId: { type: Schema.Types.ObjectId, ref: 'Staff', default: null },
    conductorName: String,
    conductorPhone: String,
    insuranceExpiry: Date,
    fitnessExpiry: Date,
    status: { type: String, enum: ['active', 'maintenance', 'inactive'], default: 'active' },
    fuelLogs: [
      {
        _id: false,
        date: { type: Date, default: Date.now },
        liters: { type: Number, min: 0, required: true },
        cost: { type: Number, min: 0, required: true },
        odometer: Number,
      },
    ],
  },
  { timestamps: true }
);
vehicleSchema.index({ schoolId: 1, vehicleCode: 1 }, { unique: true });
vehicleSchema.index({ schoolId: 1, registrationNumber: 1 }, { unique: true });
vehicleSchema.plugin(tenantGuard);

const routeSchema = new Schema(
  {
    schoolId: schoolIdField,
    routeCode: { type: String, required: true, immutable: true },
    name: { type: String, required: true, trim: true },
    vehicleId: { type: Schema.Types.ObjectId, ref: 'Vehicle', default: null },
    stops: [
      {
        _id: false,
        name: { type: String, required: true },
        pickupTime: String,
        dropTime: String,
        feeAmount: { type: Number, min: 0, default: 0 },
      },
    ],
    assignedStudents: [
      {
        _id: false,
        studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true },
        stopName: String,
      },
    ],
  },
  { timestamps: true }
);
routeSchema.index({ schoolId: 1, routeCode: 1 }, { unique: true });
routeSchema.plugin(tenantGuard);

export const Vehicle = mongoose.model('Vehicle', vehicleSchema);
export const Route = mongoose.model('Route', routeSchema);
