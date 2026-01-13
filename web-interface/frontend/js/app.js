/**
 * STM32 Dashboard - Main Application
 * WebSocket communication and state management
 */

class DashboardApp {
    constructor() {
        this.ws = null;
        this.connected = false;
        this.rawMode = true;
        this.muxChannel = 0;
        this.esc = 0;
        this.servo = 90;
        
        // Update rate tracking
        this.updateCount = 0;
        this.lastRateUpdate = Date.now();
        
        // Sensor data
        this.sensorData = {};
        
        // Event callbacks
        this.onSensorData = [];
        this.onConnectionChange = [];
        
        // Initialize
        this.init();
    }
    
    init() {
        this.connect();
        this.setupUI();
        this.startRateCounter();
    }
    
    connect() {
        const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
        const wsUrl = `${protocol}//${window.location.host}/ws`;
        
        console.log('[App] Connecting to', wsUrl);
        
        try {
            this.ws = new WebSocket(wsUrl);
            
            this.ws.onopen = () => {
                console.log('[App] WebSocket connected');
                this.setConnected(true);
            };
            
            this.ws.onclose = () => {
                console.log('[App] WebSocket disconnected');
                this.setConnected(false);
                // Reconnect after delay
                setTimeout(() => this.connect(), 2000);
            };
            
            this.ws.onerror = (error) => {
                console.error('[App] WebSocket error:', error);
            };
            
            this.ws.onmessage = (event) => {
                this.handleMessage(event.data);
            };
        } catch (error) {
            console.error('[App] Failed to create WebSocket:', error);
            setTimeout(() => this.connect(), 2000);
        }
    }
    
    setConnected(connected) {
        this.connected = connected;
        
        const statusEl = document.getElementById('connectionStatus');
        const textEl = statusEl?.querySelector('.status-text');
        
        if (connected) {
            statusEl?.classList.add('connected');
            if (textEl) textEl.textContent = 'Connected';
        } else {
            statusEl?.classList.remove('connected');
            if (textEl) textEl.textContent = 'Disconnected';
        }
        
        // Notify listeners
        this.onConnectionChange.forEach(cb => cb(connected));
    }
    
    handleMessage(data) {
        try {
            const msg = JSON.parse(data);
            
            switch (msg.type) {
                case 'sensor_data':
                case 'command_response':
                    this.updateSensorData(msg.data);
                    break;
                    
                case 'connected':
                    console.log('[App] Server state:', msg.state);
                    if (msg.state) {
                        this.rawMode = msg.state.raw_mode;
                        this.muxChannel = msg.state.mux;
                    }
                    break;
                    
                case 'pong':
                    // Heartbeat response
                    break;
                    
                case 'error':
                    console.error('[App] Server error:', msg.message);
                    break;
            }
        } catch (error) {
            console.error('[App] Failed to parse message:', error);
        }
    }
    
    updateSensorData(data) {
        this.sensorData = data;
        this.updateCount++;
        
        // Update raw mode state from data
        if (data.is_raw !== undefined) {
            this.rawMode = data.is_raw;
        }
        
        // Notify all listeners
        this.onSensorData.forEach(cb => cb(data));
    }
    
    sendCommand(cmd) {
        if (this.ws && this.ws.readyState === WebSocket.OPEN) {
            this.ws.send(JSON.stringify({
                type: 'command',
                ...cmd
            }));
        }
    }
    
    setEsc(value) {
        this.esc = Math.max(0, Math.min(100, value));
        this.sendCommand({ esc: this.esc });
    }
    
    setServo(value) {
        this.servo = Math.max(0, Math.min(180, value));
        this.sendCommand({ servo: this.servo });
    }
    
    setEscServo(esc, servo) {
        this.esc = Math.max(0, Math.min(100, esc));
        this.servo = Math.max(0, Math.min(180, servo));
        this.sendCommand({ esc: this.esc, servo: this.servo });
    }
    
    setMux(channel) {
        this.muxChannel = Math.max(0, Math.min(3, channel));
        this.sendCommand({ mux: this.muxChannel });
        this.updateMuxUI();
    }
    
    setRawMode(enabled) {
        this.rawMode = enabled;
        this.sendCommand({ raw: enabled });
        this.updateModeUI();
    }
    
    setupUI() {
        // MUX buttons
        document.querySelectorAll('.mux-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const channel = parseInt(btn.dataset.channel);
                this.setMux(channel);
            });
        });
        
        // Mode buttons
        document.querySelectorAll('.mode-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                const isRaw = btn.dataset.mode === 'raw';
                this.setRawMode(isRaw);
            });
        });
        
        // Register telemetry update callback
        this.onSensorData.push(data => this.updateTelemetry(data));
        
        // Setup keyboard controls
        this.setupKeyboardControls();
    }
    
    setupKeyboardControls() {
        // ESC step size (percentage per key press)
        const escStep = 5;
        // Servo step size (degrees per key press)
        const servoStep = 5;
        
        // Track key states for continuous control
        this.keysPressed = {};
        
        document.addEventListener('keydown', (e) => {
            // Ignore if typing in an input field
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
                return;
            }
            
            // Prevent default for arrow keys to avoid page scrolling
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                e.preventDefault();
            }
            
            // Skip if key is already pressed (avoid repeat)
            if (this.keysPressed[e.key]) return;
            this.keysPressed[e.key] = true;
            
            switch (e.key.toLowerCase()) {
                // ESC controls
                case 'w':
                case 'arrowup':
                    this.esc = Math.min(100, this.esc + escStep);
                    this.sendCommand({ esc: this.esc });
                    this.updateControlDisplay();
                    break;
                    
                case 's':
                case 'arrowdown':
                    this.esc = Math.max(0, this.esc - escStep);
                    this.sendCommand({ esc: this.esc });
                    this.updateControlDisplay();
                    break;
                
                // Servo controls
                case 'a':
                case 'arrowleft':
                    this.servo = Math.min(180, this.servo + servoStep);
                    this.sendCommand({ servo: this.servo });
                    this.updateControlDisplay();
                    break;
                    
                case 'd':
                case 'arrowright':
                    this.servo = Math.max(0, this.servo - servoStep);
                    this.sendCommand({ servo: this.servo });
                    this.updateControlDisplay();
                    break;
                
                // Emergency stop (spacebar)
                case ' ':
                    e.preventDefault();
                    this.esc = 0;
                    this.servo = 90;
                    this.sendCommand({ esc: 0, servo: 90 });
                    this.updateControlDisplay();
                    console.log('[App] Emergency stop - ESC=0, Servo=90');
                    break;
            }
        });
        
        document.addEventListener('keyup', (e) => {
            delete this.keysPressed[e.key];
        });
        
        console.log('[App] Keyboard controls enabled: W/S or ↑/↓ for ESC, A/← to increase Servo, D/→ to decrease Servo, SPACE for stop');
    }
    
    updateControlDisplay() {
        const escEl = document.getElementById('escValue');
        const servoEl = document.getElementById('servoValue');
        
        if (escEl) escEl.textContent = `${this.esc.toFixed(1)}%`;
        if (servoEl) servoEl.textContent = `${this.servo.toFixed(1)}°`;
    }
    
    updateMuxUI() {
        document.querySelectorAll('.mux-btn').forEach(btn => {
            const channel = parseInt(btn.dataset.channel);
            btn.classList.toggle('active', channel === this.muxChannel);
        });
    }
    
    updateModeUI() {
        document.querySelectorAll('.mode-btn').forEach(btn => {
            const isRaw = btn.dataset.mode === 'raw';
            btn.classList.toggle('active', isRaw === this.rawMode);
        });
        
        // Update description
        const desc = document.getElementById('modeDescription');
        if (desc) {
            desc.textContent = this.rawMode 
                ? 'Raw sensor values: ADC, IMU, Magnetometer'
                : 'Calculated: Temperatures, Battery %, Euler angles';
        }
        
        // Toggle telemetry sections
        const rawSection = document.getElementById('rawValues');
        const calcSection = document.getElementById('calcValues');
        
        if (rawSection && calcSection) {
            rawSection.classList.toggle('hidden', !this.rawMode);
            calcSection.classList.toggle('hidden', this.rawMode);
        }
    }
    
    updateTelemetry(data) {
        // Update control values display
        document.getElementById('escValue').textContent = `${data.esc?.toFixed(1) || '0.0'}%`;
        document.getElementById('servoValue').textContent = `${data.servo?.toFixed(1) || '90.0'}°`;
        
        if (data.is_raw) {
            // Raw mode telemetry
            this.setText('telAdc1', data.adc1);
            this.setText('telAdc2', data.adc2);
            this.setText('telAdc3', data.adc3);
            this.setText('telAdc4', data.adc4);
            
            this.setText('telAccelX', data.accel_x);
            this.setText('telAccelY', data.accel_y);
            this.setText('telAccelZ', data.accel_z);
            
            this.setText('telGyroX', data.gyro_x);
            this.setText('telGyroY', data.gyro_y);
            this.setText('telGyroZ', data.gyro_z);
            
            this.setText('telMagX', data.mag_x);
            this.setText('telMagY', data.mag_y);
            this.setText('telMagZ', data.mag_z);
        } else {
            // Calculated mode telemetry
            this.setText('telTemp1', `${(data.temp1 / 10).toFixed(1)} °C`);
            this.setText('telTemp2', `${(data.temp2 / 10).toFixed(1)} °C`);
            this.setText('telTemp3', `${(data.temp3 / 10).toFixed(1)} °C`);
            
            this.setText('telBattery', `${data.battery}%`);
            this.updateBatteryIndicator(data.battery);
            
            this.setText('telPitch', `${(data.pitch / 10).toFixed(1)}°`);
            this.setText('telRoll', `${(data.roll / 10).toFixed(1)}°`);
            this.setText('telYaw', `${(data.yaw / 10).toFixed(1)}° ${this.getCardinal(data.yaw / 10)}`);
        }
        
        // Common values
        this.setText('telEncoder', data.encoder);
        this.setText('telMpuTemp', data.temperature);
        
        // Update mode UI based on data
        this.updateModeUI();
    }
    
    setText(id, value) {
        const el = document.getElementById(id);
        if (el) el.textContent = value ?? '-';
    }
    
    updateBatteryIndicator(percent) {
        const fill = document.getElementById('batteryFill');
        if (fill) {
            fill.style.width = `${percent}%`;
            fill.classList.remove('low', 'medium');
            if (percent < 20) fill.classList.add('low');
            else if (percent < 50) fill.classList.add('medium');
        }
    }
    
    getCardinal(degrees) {
        const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
        const index = Math.round(degrees / 45) % 8;
        return directions[index];
    }
    
    startRateCounter() {
        setInterval(() => {
            const now = Date.now();
            const elapsed = (now - this.lastRateUpdate) / 1000;
            const rate = this.updateCount / elapsed;
            
            const rateEl = document.getElementById('updateRate');
            if (rateEl) {
                rateEl.textContent = `${rate.toFixed(1)} Hz`;
            }
            
            this.updateCount = 0;
            this.lastRateUpdate = now;
        }, 1000);
    }
}

// Global app instance
const app = new DashboardApp();

