/**
 * RC Car Dashboard - Main Application
 * WebSocket communication, physics-based controls, and state management
 * 
 * Control Physics:
 * - Throttle: Decays to 0 when released (~2-3 seconds)
 * - Steering: Springs back to center (90°) when released (~0.5 seconds)
 */

class DashboardApp {
    constructor() {
        this.ws = null;
        this.connected = false;
        this.rawMode = true;
        this.muxChannel = 0;
        
        // Actual control values (sent to car)
        this.esc = 0;
        this.servo = 90;
        
        // Target values (from input)
        this.throttleTarget = 0;
        this.steeringTarget = 90;
        
        // Physics constants
        this.THROTTLE_DECAY_RATE = 40;      // % per second (2.5s to decay from 100 to 0)
        this.THROTTLE_ACCEL_RATE = 80;      // % per second when pressing gas
        this.STEERING_SPRING_RATE = 300;    // degrees per second (0.5s to center from max)
        this.STEERING_TURN_RATE = 200;      // degrees per second when turning
        
        // Key states for RC-style control
        this.keyStates = {
            gas: false,         // W or ArrowUp
            brake: false,       // S or ArrowDown
            steerLeft: false,   // A or ArrowLeft
            steerRight: false   // D or ArrowRight
        };
        
        // Update rate tracking
        this.updateCount = 0;
        this.lastRateUpdate = Date.now();
        this.lastPhysicsUpdate = Date.now();
        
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
        this.startPhysicsLoop();
    }
    
    // ==================== Physics Loop ====================
    
    startPhysicsLoop() {
        const loop = () => {
            const now = Date.now();
            const dt = (now - this.lastPhysicsUpdate) / 1000; // Delta time in seconds
            this.lastPhysicsUpdate = now;
            
            this.updatePhysics(dt);
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
    }
    
    updatePhysics(dt) {
        let escChanged = false;
        let servoChanged = false;
        
        // ===== Throttle Physics =====
        const joystick = window.joystickController;
        const joystickThrottleActive = joystick?.isThrottleActive();
        
        if (this.keyStates.gas || joystickThrottleActive) {
            // Accelerating - move toward target
            if (joystickThrottleActive) {
                // Joystick sets target directly
                this.throttleTarget = joystick.getThrottle();
            } else {
                // Keyboard - ramp up
                this.throttleTarget = Math.min(100, this.throttleTarget + this.THROTTLE_ACCEL_RATE * dt);
            }
            
            // Smooth toward target
            const throttleDiff = this.throttleTarget - this.esc;
            const throttleChange = Math.sign(throttleDiff) * Math.min(Math.abs(throttleDiff), this.THROTTLE_ACCEL_RATE * dt);
            const newEsc = this.esc + throttleChange;
            
            if (Math.abs(newEsc - this.esc) > 0.1) {
                this.esc = Math.max(0, Math.min(100, newEsc));
                escChanged = true;
            }
        } else if (this.keyStates.brake) {
            // Braking - faster decay
            const brakeRate = this.THROTTLE_DECAY_RATE * 3; // 3x faster when braking
            const newEsc = this.esc - brakeRate * dt;
            if (newEsc !== this.esc) {
                this.esc = Math.max(0, newEsc);
                this.throttleTarget = 0;
                escChanged = true;
            }
        } else {
            // Released - decay to zero
            if (this.esc > 0) {
                const newEsc = this.esc - this.THROTTLE_DECAY_RATE * dt;
                this.esc = Math.max(0, newEsc);
                this.throttleTarget = 0;
                escChanged = true;
            }
        }
        
        // ===== Steering Physics =====
        const joystickSteeringActive = joystick?.isSteeringActive();
        
        if (this.keyStates.steerLeft || this.keyStates.steerRight || joystickSteeringActive) {
            if (joystickSteeringActive) {
                // Joystick sets target directly
                this.steeringTarget = joystick.getSteering();
            } else if (this.keyStates.steerLeft) {
                // Turn left (decrease angle toward 0)
                this.steeringTarget = Math.max(0, this.steeringTarget - this.STEERING_TURN_RATE * dt);
            } else if (this.keyStates.steerRight) {
                // Turn right (increase angle toward 180)
                this.steeringTarget = Math.min(180, this.steeringTarget + this.STEERING_TURN_RATE * dt);
            }
            
            // Move toward target
            const steerDiff = this.steeringTarget - this.servo;
            const steerChange = Math.sign(steerDiff) * Math.min(Math.abs(steerDiff), this.STEERING_TURN_RATE * dt);
            const newServo = this.servo + steerChange;
            
            if (Math.abs(newServo - this.servo) > 0.1) {
                this.servo = Math.max(0, Math.min(180, newServo));
                servoChanged = true;
            }
        } else {
            // Released - spring back to center (90°)
            if (Math.abs(this.servo - 90) > 0.5) {
                const springDiff = 90 - this.servo;
                const springChange = Math.sign(springDiff) * Math.min(Math.abs(springDiff), this.STEERING_SPRING_RATE * dt);
                this.servo = this.servo + springChange;
                this.steeringTarget = 90;
                servoChanged = true;
            } else if (this.servo !== 90) {
                this.servo = 90;
                this.steeringTarget = 90;
                servoChanged = true;
            }
        }
        
        // Send command if values changed
        if (escChanged || servoChanged) {
            this.sendCommand({ esc: this.esc, servo: this.servo });
            this.updateControlDisplay();
            this.updateVisualIndicators();
        }
    }
    
    // ==================== Input Methods ====================
    
    setThrottleTarget(value) {
        this.throttleTarget = Math.max(0, Math.min(100, value));
    }
    
    setSteeringTarget(value) {
        this.steeringTarget = Math.max(0, Math.min(180, value));
    }
    
    hardBrake() {
        // Instant stop
        this.esc = 0;
        this.servo = 90;
        this.throttleTarget = 0;
        this.steeringTarget = 90;
        this.sendCommand({ esc: 0, servo: 90 });
        this.updateControlDisplay();
        this.updateVisualIndicators();
        console.log('[App] Hard brake - ESC=0, Servo=90');
    }
    
    // ==================== WebSocket ====================
    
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
            
            this.ws.onclose = (event) => {
                console.log('[App] WebSocket disconnected', event.code);
                this.setConnected(false);
                
                // If closed due to auth failure, redirect to login
                if (event.code === 4001) {
                    window.location.href = '/login';
                    return;
                }
                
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
        
        if (data.is_raw !== undefined) {
            this.rawMode = data.is_raw;
        }
        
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
    
    // ==================== UI Methods ====================
    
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
        document.addEventListener('keydown', (e) => {
            // Ignore if typing in an input field
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') {
                return;
            }
            
            // Prevent default for control keys
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) {
                e.preventDefault();
            }
            
            const key = e.key.toLowerCase();
            
            switch (key) {
                case 'w':
                case 'arrowup':
                    this.keyStates.gas = true;
                    break;
                case 's':
                case 'arrowdown':
                    this.keyStates.brake = true;
                    break;
                case 'a':
                case 'arrowleft':
                    this.keyStates.steerLeft = true;
                    break;
                case 'd':
                case 'arrowright':
                    this.keyStates.steerRight = true;
                    break;
                case ' ':
                    this.hardBrake();
                    break;
            }
        });
        
        document.addEventListener('keyup', (e) => {
            const key = e.key.toLowerCase();
            
            switch (key) {
                case 'w':
                case 'arrowup':
                    this.keyStates.gas = false;
                    break;
                case 's':
                case 'arrowdown':
                    this.keyStates.brake = false;
                    break;
                case 'a':
                case 'arrowleft':
                    this.keyStates.steerLeft = false;
                    break;
                case 'd':
                case 'arrowright':
                    this.keyStates.steerRight = false;
                    break;
            }
        });
        
        // Handle window blur (release all keys)
        window.addEventListener('blur', () => {
            this.keyStates.gas = false;
            this.keyStates.brake = false;
            this.keyStates.steerLeft = false;
            this.keyStates.steerRight = false;
        });
        
        console.log('[App] RC-style keyboard controls enabled');
        console.log('  W/↑: Gas (hold) | S/↓: Brake | A/←: Steer Left | D/→: Steer Right | SPACE: Hard Brake');
    }
    
    updateControlDisplay() {
        const escEl = document.getElementById('escValue');
        const servoEl = document.getElementById('servoValue');
        
        if (escEl) escEl.textContent = `${this.esc.toFixed(1)}%`;
        if (servoEl) servoEl.textContent = `${this.servo.toFixed(1)}°`;
        
        // Update joystick display
        if (window.joystickController) {
            window.joystickController.setThrottle(this.esc);
            window.joystickController.setSteering(this.servo);
        }
    }
    
    updateVisualIndicators() {
        // Throttle bar
        const throttleBar = document.getElementById('throttleBar');
        const throttlePercent = document.getElementById('throttlePercent');
        if (throttleBar) throttleBar.style.height = `${this.esc}%`;
        if (throttlePercent) throttlePercent.textContent = `${Math.round(this.esc)}%`;
        
        // Steering wheel indicator
        const steeringMarker = document.getElementById('steeringMarker');
        if (steeringMarker) {
            const rotation = (this.servo - 90);
            steeringMarker.style.transform = `rotate(${rotation}deg)`;
        }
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
        
        const desc = document.getElementById('modeDescription');
        if (desc) {
            desc.textContent = this.rawMode 
                ? 'Raw sensor values: ADC, IMU, Magnetometer'
                : 'Calculated: Temperatures, Battery %, Euler angles';
        }
        
        const rawSection = document.getElementById('rawValues');
        const calcSection = document.getElementById('calcValues');
        
        if (rawSection && calcSection) {
            rawSection.classList.toggle('hidden', !this.rawMode);
            calcSection.classList.toggle('hidden', this.rawMode);
        }
    }
    
    updateTelemetry(data) {
        if (data.is_raw) {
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
            this.setText('telTemp1', `${(data.temp1 / 10).toFixed(1)} °C`);
            this.setText('telTemp2', `${(data.temp2 / 10).toFixed(1)} °C`);
            this.setText('telTemp3', `${(data.temp3 / 10).toFixed(1)} °C`);
            
            this.setText('telBattery', `${data.battery}%`);
            this.updateBatteryIndicator(data.battery);
            
            this.setText('telPitch', `${(data.pitch / 10).toFixed(1)}°`);
            this.setText('telRoll', `${(data.roll / 10).toFixed(1)}°`);
            this.setText('telYaw', `${(data.yaw / 10).toFixed(1)}° ${this.getCardinal(data.yaw / 10)}`);
        }
        
        this.setText('telEncoder', data.encoder);
        this.setText('telMpuTemp', data.temperature);
        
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
