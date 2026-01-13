# RC Car Dashboard

Web-based real-time dashboard for STM32 Black Pill RC car control via SPI.

## Features

- **Login Authentication** - Single user access (batman/robin)
- **Dual Joystick Control** - Left for throttle, right for steering
- **RC-Style Physics** - Throttle decay and steering spring-back
- Real-time sensor data visualization (ADC, IMU, Magnetometer)
- 3D IMU orientation display
- Compass and attitude gauges
- Live telemetry charts
- WebSocket for low-latency updates (~20Hz)
- **Mock Mode** - Works without SPI hardware for testing

## Requirements

- Python 3.8+
- Raspberry Pi / Jetson with SPI enabled (for real hardware)
- STM32 Black Pill connected via SPI

### Python Dependencies

```bash
pip install -r backend/requirements.txt
```

Required packages:
- fastapi
- uvicorn
- websockets
- python-multipart

## Quick Start

```bash
cd backend
pip install -r requirements.txt
python main.py
```

Open browser: **http://127.0.0.1:8000**

## Login Credentials

- **Username:** `batman`
- **Password:** `robin`

Only one user can be logged in at a time. New login kicks out previous session.

## Keyboard Controls (RC Style)

| Key | Action | Behavior |
|-----|--------|----------|
| W / ↑ | Gas | Hold to accelerate, release to coast down |
| S / ↓ | Brake | Slows down faster than coasting |
| A / ← | Steer Left | Hold to turn, release to center |
| D / → | Steer Right | Hold to turn, release to center |
| Space | Hard Brake | Instant stop (ESC=0, Servo=90) |

## Control Physics

- **Throttle**: When you release gas, ESC decays to 0 over ~2-3 seconds (like coasting)
- **Steering**: When you release steering, servo springs back to center (90°) in ~0.5 seconds
- **Joysticks**: Left joystick controls throttle (vertical), right controls steering (horizontal)

## Dual Joystick Control

| Joystick | Axis | Control |
|----------|------|---------|
| Left | Vertical | Throttle (0-100%) |
| Right | Horizontal | Steering (0-180°, center=90°) |

## MUX Channels

Click CH 0-3 buttons to switch ADC multiplexer channel.

## Data Modes

- **RAW**: Raw ADC values, IMU (accel/gyro/mag) data
- **CALC**: Calculated temperatures, battery %, Euler angles

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/login` | GET/POST | Login page |
| `/logout` | GET | Logout and redirect to login |
| `/` | GET | Dashboard UI (requires auth) |
| `/api/status` | GET | System status (requires auth) |
| `/api/sensors` | GET | Current sensor data (requires auth) |
| `/api/command` | POST | Send command to STM32 (requires auth) |
| `/ws` | WebSocket | Real-time communication (requires auth) |

## Project Structure

```
web-interface/
├── backend/
│   ├── main.py           # FastAPI server with auth
│   ├── spi_bridge.py     # Async SPI wrapper
│   ├── communication.py  # SPI protocol implementation
│   └── requirements.txt
└── frontend/
    ├── index.html        # RC Car Dashboard UI
    ├── login.html        # Login page
    ├── css/
    │   └── style.css
    └── js/
        ├── app.js        # Main app with physics controls
        ├── joystick.js   # Dual joystick control
        ├── imu3d.js      # 3D IMU visualization
        ├── gauges.js     # Compass & attitude gauges
        └── charts.js     # Live telemetry charts
```

## SPI Protocol

Communication with STM32 uses 128-byte packets:

**Command (Jetson → STM32):**
```
<ESC:50.0,SER:90.0,MUX:0,RAW:1>
```

**Response (STM32 → Jetson):**
```
<ADC1:2048,ADC2:1500,AX:100,AY:-50,AZ:16384,GX:10,GY:-5,GZ:2,MX:120,MY:-80,MZ:200,ENC:0,TEMP:2500>
```

## Mock Mode

When running without SPI hardware (e.g., on Windows/Mac for development), the server automatically runs in **Mock Mode**. You'll see:

```
[SpiBridge] Running in MOCK mode (no SPI hardware)
```

In mock mode, sensor values show zeros but all controls and UI work normally.

## Troubleshooting

### Server not responding / blank page
- Use `http://127.0.0.1:8000` instead of `localhost`
- Check Windows Firewall allows Python
- Make sure port 8000 is not in use by another application

### WebSocket disconnects
- Check browser console for errors
- Ensure you're logged in (session may have expired)

### Controls not working
- Click on the dashboard area first (to give it keyboard focus)
- Check that WebSocket shows "Connected" status
