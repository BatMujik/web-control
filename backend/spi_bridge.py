"""
SPI Bridge - Async wrapper for STM32 SPI communication
Wraps the SpiRpcClient for use with FastAPI async endpoints
"""

import asyncio
from dataclasses import dataclass, asdict
from typing import Optional, Dict, Any
import threading
import time

# Try to import the real SPI client, fall back to mock for development
try:
    from communication import SpiRpcClient, SensorData
    SPI_AVAILABLE = True
except ImportError:
    SPI_AVAILABLE = False
    
    @dataclass
    class SensorData:
        """Mock sensor data for development without SPI hardware"""
        adc1: int = 2048
        adc2: int = 1024
        adc3: int = 3000
        adc4: int = 1500
        temp1: int = 235
        temp2: int = 280
        temp3: int = 195
        battery: int = 85
        pitch: int = 50
        roll: int = -30
        yaw: int = 1250
        accel_x: int = 100
        accel_y: int = -50
        accel_z: int = 16384
        gyro_x: int = 10
        gyro_y: int = -5
        gyro_z: int = 2
        mag_x: int = 120
        mag_y: int = -80
        mag_z: int = 200
        encoder: int = 0
        temperature: int = 2500
        is_raw: bool = True


class SpiBridge:
    """
    Thread-safe async bridge to SPI communication
    
    Runs SPI operations in a separate thread to avoid blocking the async event loop.
    Provides rate-limited access to prevent SPI bus contention.
    """
    
    def __init__(self, bus: int = 0, device: int = 0, max_speed_hz: int = 1000000):
        self._lock = threading.Lock()
        self._client: Optional[Any] = None
        self._bus = bus
        self._device = device
        self._max_speed_hz = max_speed_hz
        self._connected = False
        
        # Current state
        self._esc = 0.0
        self._servo = 90.0
        self._mux = 0
        self._raw_mode = True
        
        # Last sensor data (for quick access)
        self._last_data: Optional[SensorData] = None
        self._last_update = 0.0
        
        # Mock mode for development
        self._mock_mode = not SPI_AVAILABLE
        if self._mock_mode:
            print("[SpiBridge] Running in MOCK mode (no SPI hardware)")
            self._connected = True
        
    def connect(self) -> bool:
        """Initialize SPI connection"""
        if self._mock_mode:
            self._connected = True
            return True
            
        with self._lock:
            try:
                self._client = SpiRpcClient(
                    bus=self._bus,
                    device=self._device,
                    max_speed_hz=self._max_speed_hz,
                    debug=False
                )
                self._connected = True
                print(f"[SpiBridge] Connected to SPI bus {self._bus}, device {self._device}")
                return True
            except Exception as e:
                print(f"[SpiBridge] Failed to connect: {e}")
                self._connected = False
                return False
    
    def disconnect(self):
        """Close SPI connection"""
        with self._lock:
            if self._client:
                try:
                    self._client.close()
                except:
                    pass
                self._client = None
            self._connected = False
    
    @property
    def is_connected(self) -> bool:
        return self._connected
    
    def send_command(self, esc: float = None, servo: float = None, 
                     mux: int = None, raw: bool = None) -> Optional[Dict[str, Any]]:
        """
        Send command to STM32 and get sensor data back
        Thread-safe, blocking call
        """
        # Update local state
        if esc is not None:
            self._esc = max(0.0, min(100.0, esc))
        if servo is not None:
            self._servo = max(0.0, min(180.0, servo))
        if mux is not None:
            self._mux = max(0, min(3, mux))
        if raw is not None:
            self._raw_mode = raw
        
        if self._mock_mode:
            # No mock data - return zeros when no SPI hardware
            return self._get_default_data()
        
        with self._lock:
            if not self._client or not self._connected:
                # Return default zero data when not connected
                return self._get_default_data()
            
            try:
                data = self._client.send_command(
                    esc=self._esc,
                    servo=self._servo,
                    mux=self._mux,
                    raw=1 if self._raw_mode else 0
                )
                if data:
                    self._last_data = data
                    self._last_update = time.time()
                    return self._sensor_to_dict(data)
                else:
                    # Return default data if no response
                    return self._get_default_data()
            except Exception as e:
                print(f"[SpiBridge] Command error: {e}")
                # Return default data on error
                return self._get_default_data()
    
    def _get_default_data(self) -> Dict[str, Any]:
        """Return default zero values when no data is available"""
        return {
            'adc1': 0,
            'adc2': 0,
            'adc3': 0,
            'adc4': 0,
            'temp1': 0,
            'temp2': 0,
            'temp3': 0,
            'battery': 0,
            'pitch': 0,
            'roll': 0,
            'yaw': 0,
            'accel_x': 0,
            'accel_y': 0,
            'accel_z': 0,
            'gyro_x': 0,
            'gyro_y': 0,
            'gyro_z': 0,
            'mag_x': 0,
            'mag_y': 0,
            'mag_z': 0,
            'encoder': 0,
            'temperature': 0,
            'is_raw': self._raw_mode,
            'esc': self._esc,
            'servo': self._servo,
            'mux': self._mux,
            'no_data': True  # Flag indicating no real data
        }
    
    async def send_command_async(self, esc: float = None, servo: float = None,
                                  mux: int = None, raw: bool = None) -> Optional[Dict[str, Any]]:
        """Async wrapper for send_command"""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(
            None, 
            lambda: self.send_command(esc=esc, servo=servo, mux=mux, raw=raw)
        )
    
    def get_sensor_data(self) -> Optional[Dict[str, Any]]:
        """Get latest sensor data (sends current command state)"""
        return self.send_command()
    
    async def get_sensor_data_async(self) -> Optional[Dict[str, Any]]:
        """Async wrapper for get_sensor_data"""
        loop = asyncio.get_event_loop()
        return await loop.run_in_executor(None, self.get_sensor_data)
    
    def _sensor_to_dict(self, data: SensorData) -> Dict[str, Any]:
        """Convert SensorData to dictionary for JSON serialization"""
        if hasattr(data, '__dict__'):
            return {
                'adc1': data.adc1,
                'adc2': data.adc2,
                'adc3': data.adc3,
                'adc4': data.adc4,
                'temp1': data.temp1,
                'temp2': data.temp2,
                'temp3': data.temp3,
                'battery': data.battery,
                'pitch': data.pitch,
                'roll': data.roll,
                'yaw': data.yaw,
                'accel_x': data.accel_x,
                'accel_y': data.accel_y,
                'accel_z': data.accel_z,
                'gyro_x': data.gyro_x,
                'gyro_y': data.gyro_y,
                'gyro_z': data.gyro_z,
                'mag_x': data.mag_x,
                'mag_y': data.mag_y,
                'mag_z': data.mag_z,
                'encoder': data.encoder,
                'temperature': data.temperature,
                'is_raw': data.is_raw,
                # Add computed values
                'esc': self._esc,
                'servo': self._servo,
                'mux': self._mux,
            }
        return asdict(data)
    
    @property
    def current_state(self) -> Dict[str, Any]:
        """Get current control state"""
        return {
            'esc': self._esc,
            'servo': self._servo,
            'mux': self._mux,
            'raw_mode': self._raw_mode,
            'connected': self._connected,
            'mock_mode': self._mock_mode
        }


# Singleton instance
_bridge_instance: Optional[SpiBridge] = None

def get_bridge() -> SpiBridge:
    """Get or create the global SpiBridge instance"""
    global _bridge_instance
    if _bridge_instance is None:
        _bridge_instance = SpiBridge()
        _bridge_instance.connect()
    return _bridge_instance

