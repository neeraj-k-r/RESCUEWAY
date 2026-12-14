import { z } from 'zod';

export const registerCitizenSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  phone: z.string().trim().min(6, 'Valid phone number required').max(24),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  commuterMode: z.boolean().optional().default(true),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const registerDriverSchema = z.object({
  name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
  phone: z.string().trim().min(6, 'Valid phone number required').max(24),
  password: z.string().min(6, 'Password must be at least 6 characters'),
  plateNumber: z.string().trim().min(4, 'Plate number is required').max(32),
  ambulanceType: z.enum(['ALS', 'BLS']),
  licenseNumber: z.string().trim().min(4, 'License number is required').max(64),
  hospitalId: z.string().uuid().nullable().optional(),
  lat: z.number().min(-90).max(90).optional(),
  lng: z.number().min(-180).max(180).optional(),
});

export const registerAuthoritySchema = z
  .object({
    name: z.string().trim().min(2, 'Name must be at least 2 characters').max(120),
    phone: z.string().trim().min(6, 'Valid phone number required').max(24),
    password: z.string().min(6, 'Password must be at least 6 characters'),
    role: z.enum(['POLICE', 'HOSPITAL']),
    // Required when role === 'HOSPITAL'
    hospitalName: z.string().trim().min(2).max(180).optional(),
    availableBeds: z.number().int().min(0).optional(),
    specialties: z.array(z.string().trim().min(1)).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .superRefine((data, ctx) => {
    if (data.role === 'HOSPITAL') {
      if (!data.hospitalName) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['hospitalName'],
          message: 'hospitalName is required for HOSPITAL role',
        });
      }
      if (data.lat === undefined || data.lng === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lat'],
          message: 'lat and lng coordinates are required for HOSPITAL role',
        });
      }
    }
  });

export const loginSchema = z.object({
  phone: z.string().trim().min(6, 'Phone is required'),
  password: z.string().min(1, 'Password is required'),
});

export const updateOnlineStatusSchema = z
  .object({
    isOnline: z.boolean().optional(),
    commuterMode: z.boolean().optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
  })
  .refine(
    (data) =>
      data.isOnline !== undefined ||
      data.commuterMode !== undefined ||
      (data.lat !== undefined && data.lng !== undefined),
    { message: 'Provide isOnline, commuterMode, or lat/lng coordinates to update' }
  );

export type RegisterCitizenInput = z.infer<typeof registerCitizenSchema>;
export type RegisterDriverInput = z.infer<typeof registerDriverSchema>;
export type RegisterAuthorityInput = z.infer<typeof registerAuthoritySchema>;
export type LoginInput = z.infer<typeof loginSchema>;
export type UpdateOnlineStatusInput = z.infer<typeof updateOnlineStatusSchema>;
