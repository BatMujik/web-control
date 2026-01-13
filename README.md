# STM32 Sensor Dashboard

Web-based real-time dashboard for STM32 Black Pill sensor monitoring and control via SPI.

## Features

- Real-time sensor data visualization (ADC, IMU, Magnetometer)
- 3D IMU orientation display
- Compass and attitude gauges
- Live telemetry charts
- Joystick and keyboard controls for ESC/Servo
- WebSocket for low-latency updates (~20Hz)

## Requirements

- Python 3.8+
- Raspberry Pi / Jetson with SPI enabled
- STM32 Black Pill connected via SPI

### Python Dependencies

```bash
pip install -r backend/requirements.txt
```

## Usage

### Running the Server

```bash
cd backend
python main.py
```

The server starts at `http://localhost:8000`

### Keyboard Controls

| Key | Action |
|-----|--------|
| W / ↑ | Increase ESC |
| S / ↓ | Decrease ESC |
| A / ← | Increase Servo |
| D / → | Decrease Servo |
| Space | Emergency Stop (ESC=0, Servo=90) |

### MUX Channels

Click CH 0-3 buttons to switch ADC multiplexer channel.

### Data Modes

- **RAW**: Raw ADC values, IMU (accel/gyro/mag) data
- **CALC**: Calculated temperatures, battery %, Euler angles

## API Endpoints

| Endpoint | Method | Description |
|----------|--------|-------------|
| `/` | GET | Dashboard UI |
| `/api/status` | GET | System status |
| `/api/sensors` | GET | Current sensor data |
| `/api/command` | POST | Send command to STM32 |
| `/ws` | WebSocket | Real-time bidirectional communication |

### WebSocket Messages

**Client → Server:**
```json
{
  "type": "command",
  "esc": 50,
  "servo": 90,
  "mux": 0,
  "raw": true
}
```

**Server → Client:**
```json
{
  "type": "sensor_data",
  "data": {
    "adc1": 2048,
    "adc2": 1500,
    "pitch": 0,
    "roll": 0,
    "yaw": 0,
    ...
  }
}
```

## Project Structure

```
web-interface/
├── backend/
│   ├── main.py           # FastAPI server
│   ├── spi_bridge.py     # Async SPI wrapper
│   ├── communication.py  # SPI protocol implementation
│   └── requirements.txt
└── frontend/
    ├── index.html        # Dashboard UI
    ├── css/
    │   └── style.css
    └── js/
        ├── app.js        # Main app & WebSocket
        ├── joystick.js   # Joystick control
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



Sending command: CMD,SER,1000
TX HEX: 43 4D 44 2C 53 45 52 2C 31 30 30 30 0D 00 00 00 00 00 00 00
TX STR: [CMD,SER,1000..................]
RX HEX: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
RX STR: [..............................]
Response: []
------------------------------------------------------------

Sending command: CMD,SER,1500
TX HEX: 43 4D 44 2C 53 45 52 2C 31 35 30 30 0D 00 00 00 00 00 00 00
TX STR: [CMD,SER,1500..................]
RX HEX: 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00 00
RX STR: [..............................]
Response: []
------------------------------------------------------------
^C
