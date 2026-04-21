import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import cors from 'cors';
import { SerialPort } from 'serialport';
import { ReadlineParser } from '@serialport/parser-readline';
import dotenv from 'dotenv';

dotenv.config();

const app = express();
const httpServer = createServer(app);

// Dynamic CORS based on environment
const ALLOWED_ORIGIN = process.env.ALLOWED_ORIGIN || "*";

const io = new Server(httpServer, {
    cors: {
        origin: ALLOWED_ORIGIN,
        methods: ["GET", "POST"]
    }
});

app.use(cors());
app.use(express.json());

const PORT = process.env.PORT || 3000;
const SERIAL_PORT_PATH = process.env.SERIAL_PORT || 'COM24';
const BAUD_RATE = 9600;

let latestSensorData = {
    co2: 400,
    ch4: 1.0,
    h2s: 0.1,
    nh3: 0.1,
    presence: 0,
    storageDays: 0,
    timestamp: new Date()
};

let deviceStatus = "disconnected";

// Initialize Serial Port (Only if available locally)
let port;
if (process.env.NODE_ENV !== 'production') {
    try {
        port = new SerialPort({
            path: SERIAL_PORT_PATH,
            baudRate: BAUD_RATE,
            autoOpen: true
        });

        const parser = port.pipe(new ReadlineParser({ delimiter: '\r\n' }));

        port.on('open', () => {
            console.log(`Serial Port ${SERIAL_PORT_PATH} opened`);
            deviceStatus = "connected";
        });

        port.on('error', (err) => {
            console.warn('Serial Port Error (Expected in Cloud):', err.message);
            deviceStatus = "disconnected";
        });

        parser.on('data', (data) => {
            handleNewData(data);
        });

    } catch (err) {
        console.warn('Could not setup serial port. This is normal in cloud environments.');
        startSimulation();
    }
} else {
    console.log('Production mode: Waiting for API-based telemetry or Simulation fallback.');
    startSimulation();
}

function handleNewData(data) {
    try {
        // Expected format: co2,ch4,h2s,nh3,presence,days
        const values = typeof data === 'string' ? data.split(',') : data;
        
        if (Array.isArray(values) && values.length >= 6) {
            latestSensorData = {
                co2: parseFloat(values[0]) || 400,
                ch4: parseFloat(values[1]) || 0,
                h2s: parseFloat(values[2]) || 0,
                nh3: parseFloat(values[3]) || 0,
                presence: parseInt(values[4]) || 0,
                storageDays: parseInt(values[5]) || 0,
                timestamp: new Date()
            };
            
            const payload = {
                deviceStatus: deviceStatus === "simulation" ? "simulation" : "connected",
                sensorData: latestSensorData,
                prediction: calculatePrediction(latestSensorData)
            };

            io.emit('sensorData', payload);
        }
    } catch (err) {
        console.error('Error processing data:', err);
    }
}

function startSimulation() {
    if (deviceStatus === "simulation") return;
    deviceStatus = "simulation";
    console.log('Starting Simulation mode...');
    
    setInterval(() => {
        const mockData = [
            (400 + Math.random() * 200).toFixed(2),
            (1.0 + Math.random() * 5).toFixed(2),
            (0.1 + Math.random() * 2).toFixed(2),
            (0.1 + Math.random() * 1.5).toFixed(2),
            Math.random() > 0.5 ? 1 : 0,
            Math.floor(Math.random() * 10)
        ];
        handleNewData(mockData);
    }, 5000);
}

// Prediction Logic
function calculatePrediction(data) {
    const { co2, ch4, h2s, nh3, storageDays } = data;
    
    let status = 'Fresh';
    let riskScore = 0;
    let recommendation = 'Safe to consume';
    let timeRemaining = '5 Days';

    const rotMarker = nh3 > 20 || h2s > 5;
    const gasMarker = co2 > 1000 || ch4 > 50;

    if (rotMarker || storageDays > 7) {
        status = 'Spoiled';
        riskScore = 95;
        recommendation = 'Do not consume. Dispose immediately.';
        timeRemaining = '0 Days';
    } else if (gasMarker || storageDays > 4) {
        status = 'Consume Soon';
        riskScore = 65;
        recommendation = 'Strong ripening/fermentation detected. Eat within 24h.';
        timeRemaining = '1 Day';
    } else {
        riskScore = Math.min(40, (nh3 * 2) + (h2s * 5) + (co2 / 200));
    }

    return {
        status,
        riskScore: Math.round(riskScore),
        recommendation,
        timeRemaining
    };
}

// --- API Routes ---

// 1. Telemetry Endpoint for Cloud IoT (The alternative to Serial)
app.post('/api/telemetry', (req, res) => {
    const { csvData, secretString } = req.body;
    
    // Simple security check (Add your own API key logic here)
    if (process.env.API_SECRET && secretString !== process.env.API_SECRET) {
        return res.status(401).json({ error: "Unauthorized" });
    }

    if (csvData) {
        deviceStatus = "connected";
        handleNewData(csvData);
        return res.json({ success: true, message: "Data received" });
    }
    
    res.status(400).json({ error: "No data provided" });
});

app.get('/health', (req, res) => {
    res.json({ status: "ok", device: deviceStatus });
});

app.get('/latest', (req, res) => {
    res.json({
        deviceStatus,
        sensorData: latestSensorData,
        prediction: calculatePrediction(latestSensorData)
    });
});

httpServer.listen(PORT, () => {
    console.log(`Server running at http://localhost:${PORT}`);
});

