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
        
        // Cruise control
        this.cruiseControlActive = false;
        this.cruiseSpeed = 0;
        
        // Physics constants
        this.THROTTLE_DECAY_RATE = 40;      // % per second (2.5s to decay from 100 to 0)
        this.THROTTLE_ACCEL_RATE = 100;     // % per second when pressing gas
        this.STEERING_SPRING_RATE = 300;    // degrees per second (0.5s to center from max)
        this.STEERING_TURN_RATE = 250;      // degrees per second when turning
        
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
        this.lastCommandSent = 0;
        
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
        
        // Initial display update
        this.updateControlDisplay();
        this.updateVisualIndicators();
        
        console.log('[App] RC Car Dashboard initialized');
    }
    
    // ==================== Physics Loop ====================
    
    startPhysicsLoop() {
        const loop = () => {
            const now = Date.now();
            const dt = Math.min((now - this.lastPhysicsUpdate) / 1000, 0.1); // Cap dt at 100ms
            this.lastPhysicsUpdate = now;
            
            this.updatePhysics(dt);
            requestAnimationFrame(loop);
        };
        requestAnimationFrame(loop);
        console.log('[App] Physics loop started');
    }
    
    updatePhysics(dt) {
        if (dt <= 0) return;
        
        const prevEsc = this.esc;
        const prevServo = this.servo;
        
        // ===== Throttle Physics =====
        const joystick = window.joystickController;
        const joystickThrottleActive = joystick?.isThrottleActive() || false;
        
        if (this.cruiseControlActive) {
            // Cruise control is active - maintain cruise speed but allow adjustments
            if (this.keyStates.gas || joystickThrottleActive) {
                // Adjust cruise speed up
                if (joystickThrottleActive) {
                    this.cruiseSpeed = joystick.getThrottle();
                } else {
                    this.cruiseSpeed = Math.min(100, this.cruiseSpeed + this.THROTTLE_ACCEL_RATE * dt * 0.5);
                }
            } else if (this.keyStates.brake) {
                // Adjust cruise speed down (but not cancel)
                this.cruiseSpeed = Math.max(0, this.cruiseSpeed - this.THROTTLE_DECAY_RATE * dt);
            }
            
            // Move ESC toward cruise speed
            if (this.esc < this.cruiseSpeed) {
                this.esc = Math.min(this.cruiseSpeed, this.esc + this.THROTTLE_ACCEL_RATE * dt);
            } else {
                this.esc = Math.max(this.cruiseSpeed, this.esc - this.THROTTLE_DECAY_RATE * dt);
            }
            this.throttleTarget = this.cruiseSpeed;
        } else if (this.keyStates.gas || joystickThrottleActive) {
            // Accelerating (normal mode)
            if (joystickThrottleActive) {
                this.throttleTarget = joystick.getThrottle();
            } else {
                this.throttleTarget = Math.min(100, this.throttleTarget + this.THROTTLE_ACCEL_RATE * dt);
            }
            
            // Move ESC toward target
            if (this.esc < this.throttleTarget) {
                this.esc = Math.min(this.throttleTarget, this.esc + this.THROTTLE_ACCEL_RATE * dt);
            } else {
                this.esc = Math.max(this.throttleTarget, this.esc - this.THROTTLE_DECAY_RATE * dt);
            }
        } else if (this.keyStates.brake) {
            // Braking - fast decay
            this.throttleTarget = 0;
            this.esc = Math.max(0, this.esc - this.THROTTLE_DECAY_RATE * 3 * dt);
        } else {
            // Coasting - slow decay
            this.throttleTarget = 0;
            if (this.esc > 0.1) {
                this.esc = Math.max(0, this.esc - this.THROTTLE_DECAY_RATE * dt);
            } else {
                this.esc = 0;
            }
        }
        
        // ===== Steering Physics =====
        const joystickSteeringActive = joystick?.isSteeringActive() || false;
        
        if (this.keyStates.steerLeft || this.keyStates.steerRight || joystickSteeringActive) {
            if (joystickSteeringActive) {
                this.steeringTarget = joystick.getSteering();
            } else if (this.keyStates.steerLeft) {
                this.steeringTarget = Math.max(0, this.steeringTarget - this.STEERING_TURN_RATE * dt);
            } else if (this.keyStates.steerRight) {
                this.steeringTarget = Math.min(180, this.steeringTarget + this.STEERING_TURN_RATE * dt);
            }
            
            // Move servo toward target
            const diff = this.steeringTarget - this.servo;
            if (Math.abs(diff) > 0.1) {
                const change = Math.sign(diff) * Math.min(Math.abs(diff), this.STEERING_TURN_RATE * dt);
                this.servo = this.servo + change;
            }
        } else {
            // Spring back to center
            this.steeringTarget = 90;
            const diff = 90 - this.servo;
            if (Math.abs(diff) > 0.5) {
                const change = Math.sign(diff) * Math.min(Math.abs(diff), this.STEERING_SPRING_RATE * dt);
                this.servo = this.servo + change;
            } else {
                this.servo = 90;
            }
        }
        
        // Clamp values
        this.esc = Math.max(0, Math.min(100, this.esc));
        this.servo = Math.max(0, Math.min(180, this.servo));
        
        // Send command if values changed significantly OR periodically
        const escChanged = Math.abs(this.esc - prevEsc) > 0.05;
        const servoChanged = Math.abs(this.servo - prevServo) > 0.1;
        const timeSinceLastCommand = Date.now() - this.lastCommandSent;
        
        if (escChanged || servoChanged || timeSinceLastCommand > 100) {
            this.sendCommand({ esc: this.esc, servo: this.servo });
            this.lastCommandSent = Date.now();
        }
        
        // Always update display
        this.updateControlDisplay();
        this.updateVisualIndicators();
        
        // Update cruise UI if active (shows current cruise speed)
        if (this.cruiseControlActive) {
            this.updateCruiseUI();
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
        // Instant stop - also cancels cruise control
        this.esc = 0;
        this.servo = 90;
        this.throttleTarget = 0;
        this.steeringTarget = 90;
        this.keyStates.gas = false;
        this.keyStates.brake = false;
        this.keyStates.steerLeft = false;
        this.keyStates.steerRight = false;
        
        // Cancel cruise control
        if (this.cruiseControlActive) {
            this.cruiseControlActive = false;
            this.cruiseSpeed = 0;
            this.updateCruiseUI();
            console.log('[App] Cruise control cancelled by hard brake');
        }
        
        this.sendCommand({ esc: 0, servo: 90 });
        this.updateControlDisplay();
        this.updateVisualIndicators();
        
        // Visual feedback
        const brakeBtn = document.getElementById('hardBrakeBtn');
        if (brakeBtn) {
            brakeBtn.classList.add('active');
            setTimeout(() => brakeBtn.classList.remove('active'), 200);
        }
        
        console.log('[App] HARD BRAKE - ESC=0, Servo=90');
    }
    
    toggleCruiseControl() {
        if (this.cruiseControlActive) {
            // Deactivate cruise control
            this.cruiseControlActive = false;
            this.cruiseSpeed = 0;
            console.log('[App] Cruise control OFF');
        } else {
            // Activate cruise control at current speed (even 0%)
            this.cruiseControlActive = true;
            this.cruiseSpeed = this.esc;
            console.log(`[App] Cruise control ON at ${this.cruiseSpeed.toFixed(1)}%`);
        }
        this.updateCruiseUI();
    }
    
    updateCruiseUI() {
        const cruiseBtn = document.getElementById('cruiseBtn');
        if (cruiseBtn) {
            cruiseBtn.classList.toggle('active', this.cruiseControlActive);
            if (this.cruiseControlActive) {
                cruiseBtn.textContent = `🚗 CRUISE: ${Math.round(this.cruiseSpeed)}%`;
            } else {
                cruiseBtn.textContent = '🚗 CRUISE (C)';
            }
        }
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
                
                if (event.code === 4001) {
                    window.location.href = '/login';
                    return;
                }
                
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
        
        // Hard Brake button
        const brakeBtn = document.getElementById('hardBrakeBtn');
        if (brakeBtn) {
            brakeBtn.addEventListener('click', () => this.hardBrake());
        }
        
        // Cruise Control button
        const cruiseBtn = document.getElementById('cruiseBtn');
        if (cruiseBtn) {
            cruiseBtn.addEventListener('click', () => this.toggleCruiseControl());
        }
        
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
            
            switch (e.key) {
                case 'w':
                case 'W':
                case 'ArrowUp':
                    if (!this.keyStates.gas) {
                        this.keyStates.gas = true;
                        console.log('[Input] Gas ON');
                    }
                    break;
                case 's':
                case 'S':
                case 'ArrowDown':
                    if (!this.keyStates.brake) {
                        this.keyStates.brake = true;
                        console.log('[Input] Brake ON');
                    }
                    break;
                case 'a':
                case 'A':
                case 'ArrowLeft':
                    if (!this.keyStates.steerLeft) {
                        this.keyStates.steerLeft = true;
                        console.log('[Input] Steer Left ON');
                    }
                    break;
                case 'd':
                case 'D':
                case 'ArrowRight':
                    if (!this.keyStates.steerRight) {
                        this.keyStates.steerRight = true;
                        console.log('[Input] Steer Right ON');
                    }
                    break;
                case ' ':
                    this.hardBrake();
                    break;
                case 'c':
                case 'C':
                    this.toggleCruiseControl();
                    break;
            }
        });
        
        document.addEventListener('keyup', (e) => {
            switch (e.key) {
                case 'w':
                case 'W':
                case 'ArrowUp':
                    this.keyStates.gas = false;
                    console.log('[Input] Gas OFF');
                    break;
                case 's':
                case 'S':
                case 'ArrowDown':
                    this.keyStates.brake = false;
                    console.log('[Input] Brake OFF');
                    break;
                case 'a':
                case 'A':
                case 'ArrowLeft':
                    this.keyStates.steerLeft = false;
                    console.log('[Input] Steer Left OFF');
                    break;
                case 'd':
                case 'D':
                case 'ArrowRight':
                    this.keyStates.steerRight = false;
                    console.log('[Input] Steer Right OFF');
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
        
        console.log('[App] Keyboard controls ready:');
        console.log('  W/↑: Gas | S/↓: Brake | A/←: Left | D/→: Right | SPACE: Hard Brake | C: Cruise');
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
