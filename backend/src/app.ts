import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import authRoutes from './routes/authRoutes';
import healthRoutes from './routes/healthRoutes';
import hospitalRoutes from './routes/hospitalRoutes';
import incidentRoutes from './routes/incidentRoutes';
import mapRoutes from './routes/mapRoutes';
import policeRoutes from './routes/policeRoutes';
import userRoutes from './routes/userRoutes';

const app = express();

app.use(helmet());
app.use(cors());
app.use(express.json());

app.use('/api', healthRoutes);
app.use('/api/auth', authRoutes);
app.use('/api/hospitals', hospitalRoutes);
app.use('/api/incidents', incidentRoutes);
app.use('/api/map', mapRoutes);
app.use('/api/police', policeRoutes);
app.use('/api/users', userRoutes);

export default app;
