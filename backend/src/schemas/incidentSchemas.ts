import { z } from 'zod';

export const reportIncidentSchema = z.object({
  lat: z.number().min(-90).max(90),
  lng: z.number().min(-180).max(180),
  severity: z.enum(['MINOR', 'SEVERE', 'CRITICAL']),
  incidentType: z.string().trim().min(2, 'incidentType is required').max(64),
});

export type ReportIncidentInput = z.infer<typeof reportIncidentSchema>;
