import spidev
import time
import re
from dataclasses import dataclass
from typing import Optional

@dataclass
class SensorData:
    """Data structure for sensor readings from STM32
    
    RAW mode (raw=1): ADC1-4 are raw 12-bit values, raw IMU data
    Calculated mode (raw=0): T1-T3 temps, battery %, fused Euler angles
    """
    # Raw mode fields
    adc1: int = 0
    adc2: int = 0
    adc3: int = 0
    adc4: int = 0
    # Calculated mode fields
    temp1: int = 0      # Temperature in 0.1°C (e.g., 235 = 23.5°C)
    temp2: int = 0
    temp3: int = 0
    battery: int = 0    # Battery percentage (0-100)
    # Euler angles (calculated mode, in 0.1 degrees)
    pitch: int = 0      # Pitch in 0.1° (e.g., 150 = 15.0°)
    roll: int = 0       # Roll in 0.1°
    yaw: int = 0        # Yaw in 0.1° (0-3599, relative to true north)
    # IMU data (raw mode only)
    accel_x: int = 0
    accel_y: int = 0
    accel_z: int = 0
    gyro_x: int = 0
    gyro_y: int = 0
    gyro_z: int = 0
    mag_x: int = 0
    mag_y: int = 0
    mag_z: int = 0
    encoder: int = 0
    temperature: int = 0  # MPU6050 temperature (raw)
    is_raw: bool = True   # Flag indicating which mode
    
    def __str__(self):
        if self.is_raw:
            return (f"ADC: [{self.adc1}, {self.adc2}, {self.adc3}, {self.adc4}] | "
                    f"Accel: [{self.accel_x}, {self.accel_y}, {self.accel_z}] | "
                    f"Gyro: [{self.gyro_x}, {self.gyro_y}, {self.gyro_z}] | "
                    f"Mag: [{self.mag_x}, {self.mag_y}, {self.mag_z}] | "
                    f"Enc: {self.encoder} | Temp: {self.temperature}")
        else:
            t1 = self.temp1 / 10.0
            t2 = self.temp2 / 10.0
            t3 = self.temp3 / 10.0
            p = self.pitch / 10.0
            r = self.roll / 10.0
            y = self.yaw / 10.0
            return (f"T: [{t1:.1f}°C, {t2:.1f}°C, {t3:.1f}°C] | BAT: {self.battery}% | "
                    f"Pitch: {p:.1f}° | Roll: {r:.1f}° | Yaw: {y:.1f}° (N) | "
                    f"Enc: {self.encoder}")
    
    def get_heading_cardinal(self) -> str:
        """Get cardinal direction from yaw angle"""
        y = self.yaw / 10.0
        if y >= 337.5 or y < 22.5:
            return "N"
        elif y < 67.5:
            return "NE"
        elif y < 112.5:
            return "E"
        elif y < 157.5:
            return "SE"
        elif y < 202.5:
            return "S"
        elif y < 247.5:
            return "SW"
        elif y < 292.5:
            return "W"
        else:
            return "NW"


class SpiRpcClient:
    """SPI RPC client for communication with STM32
    
    Protocol:
    - Jetson TX: <ESC:float,SER:float,MUX:0-3>
    - STM32 RX: Always responds with sensor data
    """
    
    BUFFER_SIZE = 128  # 128-byte packets
    
    def __init__(self, bus=0, device=0, max_speed_hz=1000000, debug=True):
        self.spi = spidev.SpiDev()
        self.spi.open(bus, device)
        self.spi.max_speed_hz = max_speed_hz
        self.spi.mode = 1  # CPOL=0, CPHA=1 (match STM32 SPI_PHASE_2EDGE)
        self.spi.bits_per_word = 8
        self.spi.lsbfirst = False
        self.debug = debug
        
        # Current control values
        self._esc = 0.0
        self._servo = 90.0
        self._mux = 0
        self._raw = 1  # Default to raw mode
        
        print(f"SPI configured: mode={self.spi.mode}, speed={self.spi.max_speed_hz}Hz, buffer={self.BUFFER_SIZE}B")
    
    def _build_packet(self, message: str) -> list:
        """Build a 128-byte packet from message string"""
        data_bytes = [ord(c) for c in message]
        
        # Pad with zeros to BUFFER_SIZE
        while len(data_bytes) < self.BUFFER_SIZE:
            data_bytes.append(0)
        
        return data_bytes[:self.BUFFER_SIZE]
    
    def _send_receive(self, message: str) -> str:
        """Send message and receive response"""
        data_bytes = self._build_packet(message)
        
        if self.debug:
            ascii_str = ''.join([chr(b) if 32 <= b <= 126 else '.' for b in data_bytes[:50]])
            print(f"TX: [{ascii_str}]")
        
        # Send command
        self.spi.xfer2(data_bytes)
        
        # Wait for STM32 to process and prepare response
        time.sleep(0.015)
        
        # Send dummy transfer to receive the response
        dummy_bytes = [0x00] * self.BUFFER_SIZE
        rx_bytes = self.spi.xfer2(dummy_bytes)
        
        if self.debug:
            rx_ascii = ''.join([chr(b) if 32 <= b <= 126 else '.' for b in rx_bytes[:70]])
            print(f"RX: [{rx_ascii}]")
        
        # Parse response
        rx_clean_bytes = [b for b in rx_bytes if b != 0]
        if rx_clean_bytes:
            try:
                return bytes(rx_clean_bytes).decode('ascii', errors='ignore').strip()
            except:
                return ""
        return ""
    
    def _parse_sensor_data(self, response: str) -> Optional[SensorData]:
        """Parse sensor response like <ADC1:2048,ADC2:1024,...>"""
        if not response.startswith('<') or '>' not in response:
            return None
        
        match = re.search(r'<(.+?)>', response)
        if not match:
            return None
        
        content = match.group(1)
        data = SensorData()
        
        for pair in content.split(','):
            if ':' not in pair:
                continue
            key, value = pair.split(':', 1)
            try:
                val = int(value)
                # Raw mode fields
                if key == 'ADC1':
                    data.adc1 = val
                    data.is_raw = True
                elif key == 'ADC2':
                    data.adc2 = val
                elif key == 'ADC3':
                    data.adc3 = val
                elif key == 'ADC4':
                    data.adc4 = val
                # Calculated mode fields
                elif key == 'T1':
                    data.temp1 = val
                    data.is_raw = False
                elif key == 'T2':
                    data.temp2 = val
                elif key == 'T3':
                    data.temp3 = val
                elif key == 'BAT':
                    data.battery = val
                # Euler angles (calculated mode)
                elif key == 'P':
                    data.pitch = val
                elif key == 'R':
                    data.roll = val
                elif key == 'Y':
                    data.yaw = val
                # IMU fields (raw mode)
                elif key == 'AX':
                    data.accel_x = val
                elif key == 'AY':
                    data.accel_y = val
                elif key == 'AZ':
                    data.accel_z = val
                elif key == 'GX':
                    data.gyro_x = val
                elif key == 'GY':
                    data.gyro_y = val
                elif key == 'GZ':
                    data.gyro_z = val
                elif key == 'MX':
                    data.mag_x = val
                elif key == 'MY':
                    data.mag_y = val
                elif key == 'MZ':
                    data.mag_z = val
                elif key == 'ENC':
                    data.encoder = val
                elif key == 'TEMP':
                    data.temperature = val
            except ValueError:
                continue
        
        return data
    
    def send_command(self, esc: float = None, servo: float = None, mux: int = None, raw: int = None) -> Optional[SensorData]:
        """
        Send combined command to STM32 and receive sensor data
        
        Args:
            esc: ESC speed (0-100%), None to keep current value
            servo: Servo angle (0-180 degrees), None to keep current value
            mux: MUX channel (0-3), None to keep current value
            raw: Raw mode (0=calculated, 1=raw), None to keep current value
            
        Returns:
            SensorData object with all sensor readings, or None if parsing failed
        """
        # Update stored values if provided
        if esc is not None:
            self._esc = max(0.0, min(100.0, esc))
        if servo is not None:
            self._servo = max(0.0, min(180.0, servo))
        if mux is not None:
            self._mux = max(0, min(3, mux))
        if raw is not None:
            self._raw = 1 if raw else 0
        
        # Build command packet
        cmd = f"<ESC:{self._esc:.1f},SER:{self._servo:.1f},MUX:{self._mux},RAW:{self._raw}>"
        
        if self.debug:
            mode = "RAW" if self._raw else "CALC"
            print(f"\n>>> Command: ESC={self._esc}%, SER={self._servo}°, MUX={self._mux}, MODE={mode}")
        
        response = self._send_receive(cmd)
        return self._parse_sensor_data(response)
    
    def set_esc(self, percent: float) -> Optional[SensorData]:
        """Set ESC speed and get sensor data"""
        return self.send_command(esc=percent)
    
    def set_servo(self, degrees: float) -> Optional[SensorData]:
        """Set servo angle and get sensor data"""
        return self.send_command(servo=degrees)
    
    def set_mux(self, channel: int) -> Optional[SensorData]:
        """Set MUX channel and get sensor data"""
        return self.send_command(mux=channel)
    
    def set_raw_mode(self, enabled: bool) -> Optional[SensorData]:
        """Enable/disable raw mode and get sensor data"""
        return self.send_command(raw=1 if enabled else 0)
    
    def get_sensor_data(self) -> Optional[SensorData]:
        """Get sensor data (sends current values)"""
        return self.send_command()
    
    def get_sensor_data_raw(self) -> Optional[SensorData]:
        """Get raw sensor data"""
        return self.send_command(raw=1)
    
    def get_sensor_data_calculated(self) -> Optional[SensorData]:
        """Get calculated sensor data (temps in 0.1°C, battery %)"""
        return self.send_command(raw=0)
    
    def close(self):
        """Close SPI connection"""
        self.spi.close()
        print("SPI connection closed")


if __name__ == "__main__":
    client = SpiRpcClient(debug=True)
    
    try:
        print("\n" + "="*60)
        print("STM32 SPI Sensor Communication Test")
        print("Protocol: <ESC:float,SER:float,MUX:0-3,RAW:0/1>")
        print("="*60)
        
        # Test RAW mode
        print("\n--- RAW Mode Test ---")
        data = client.get_sensor_data_raw()
        if data:
            print(f"RAW: {data}")
        
        # Test CALCULATED mode
        print("\n--- Calculated Mode Test ---")
        data = client.get_sensor_data_calculated()
        if data:
            print(f"CALC: {data}")
        
        # Test combined command
        print("\n--- Combined Command Test ---")
        data = client.send_command(esc=0, servo=90, mux=0, raw=1)
        if data:
            print(f"Sensor Data: {data}")
        
        # Test servo sweep
        print("\n--- Servo Sweep ---")
        for angle in [0, 45, 90, 135, 180, 90]:
            data = client.set_servo(angle)
            if data:
                print(f"  Angle {angle}° -> ADC: [{data.adc1}, {data.adc2}, {data.adc3}, {data.adc4}]")
            time.sleep(0.3)
        
        # Test MUX channels
        print("\n--- MUX Channel Test ---")
        for ch in [0, 1, 2, 3]:
            data = client.set_mux(ch)
            if data:
                print(f"  MUX {ch} -> ADC1: {data.adc1}")
            time.sleep(0.2)
        
        # Continuous sensor reading with mode toggle
        print("\n--- Continuous Sensor Stream (toggle 'r' for raw/calc) ---")
        print("Press Ctrl+C to stop\n")
        
        use_raw = True
        counter = 0
        while True:
            # Toggle mode every 50 iterations for demo
            if counter % 50 == 0:
                use_raw = not use_raw
                client.set_raw_mode(use_raw)
                mode_str = "RAW" if use_raw else "CALCULATED"
                print(f"\n[Switched to {mode_str} mode]")
            
            data = client.get_sensor_data()
            if data:
                print(f"\r{data}", end='', flush=True)
            time.sleep(0.1)
            counter += 1
            
    except KeyboardInterrupt:
        print("\n\nExiting...")
    finally:
        client.send_command(esc=0, servo=90, mux=0, raw=1)  # Safe state
        client.close()

