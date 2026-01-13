/**
 * RC Car Dashboard - Dual Joystick Controller
 * Left joystick: Throttle/ESC (vertical only - up/down)
 * Right joystick: Steering/Servo (horizontal only - left/right)
 * Uses nipple.js for touch/mouse control
 */

class DualJoystickController {
    constructor() {
        this.throttleJoystick = null;
        this.steeringJoystick = null;
        this.throttle = 0;      // 0-100
        this.steering = 90;     // 0-180 (90 = center)
        this.throttleActive = false;
        this.steeringActive = false;
        
        this.init();
    }
    
    init() {
        const throttleZone = document.getElementById('throttleZone');
        const steeringZone = document.getElementById('steeringZone');
        
        if (typeof nipplejs === 'undefined') {
            console.error('[Joystick] nipplejs not found');
            return;
        }
        
        // Create Throttle/ESC Joystick (Left - VERTICAL only: up/down)
        if (throttleZone) {
            this.throttleJoystick = nipplejs.create({
                zone: throttleZone,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: '#00ff88',  // Green for throttle
                size: 100,
                restOpacity: 0.75,
                fadeTime: 100,
                lockY: true  // Lock to VERTICAL movement only (up/down)
            });
            
            this.throttleJoystick.on('start', () => {
                this.throttleActive = true;
                console.log('[Joystick] Throttle START');
            });
            
            this.throttleJoystick.on('move', (evt, data) => {
                this.handleThrottleMove(data);
            });
            
            this.throttleJoystick.on('end', () => {
                this.throttleActive = false;
                console.log('[Joystick] Throttle END');
            });
            
            console.log('[Joystick] Throttle joystick initialized (VERTICAL)');
        }
        
        // Create Steering/Servo Joystick (Right - HORIZONTAL only: left/right)
        if (steeringZone) {
            this.steeringJoystick = nipplejs.create({
                zone: steeringZone,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: '#00d4ff',  // Cyan for steering
                size: 100,
                restOpacity: 0.75,
                fadeTime: 100,
                lockX: true  // Lock to HORIZONTAL movement only (left/right)
            });
            
            this.steeringJoystick.on('start', () => {
                this.steeringActive = true;
                console.log('[Joystick] Steering START');
            });
            
            this.steeringJoystick.on('move', (evt, data) => {
                this.handleSteeringMove(data);
            });
            
            this.steeringJoystick.on('end', () => {
                this.steeringActive = false;
                console.log('[Joystick] Steering END');
            });
            
            console.log('[Joystick] Steering joystick initialized (HORIZONTAL)');
        }
    }
    
    handleThrottleMove(data) {
        if (!data.vector) return;
        
        // Y axis: VERTICAL movement (lockX means only Y changes)
        // UP (positive y) = 100%, CENTER = 0%, DOWN = 0% (no reverse)
        const val = data.vector.y;
        this.throttle = Math.max(0, val * 100);
        this.throttle = Math.max(0, Math.min(100, this.throttle));
        
        console.log(`[Joystick] Throttle: y=${val.toFixed(2)} → ${this.throttle.toFixed(1)}%`);
        
        // Update app with new throttle target
        if (typeof app !== 'undefined') {
            app.setThrottleTarget(this.throttle);
        }
        
        this.updateThrottleDisplay();
    }
    
    handleSteeringMove(data) {
        if (!data.vector) return;
        
        // X axis: HORIZONTAL movement (lockY means only X changes)
        // LEFT (-1) = 0°, CENTER (0) = 90°, RIGHT (+1) = 180°
        const val = data.vector.x;
        this.steering = 90 + (val * 90);
        this.steering = Math.max(0, Math.min(180, this.steering));
        
        console.log(`[Joystick] Steering: x=${val.toFixed(2)} → ${this.steering.toFixed(1)}°`);
        
        // Update app with new steering target
        if (typeof app !== 'undefined') {
            app.setSteeringTarget(this.steering);
        }
        
        this.updateSteeringDisplay();
    }
    
    updateThrottleDisplay() {
        const escEl = document.getElementById('escValue');
        const throttleBar = document.getElementById('throttleBar');
        const throttlePercent = document.getElementById('throttlePercent');
        
        if (escEl) escEl.textContent = `${this.throttle.toFixed(1)}%`;
        if (throttleBar) throttleBar.style.height = `${this.throttle}%`;
        if (throttlePercent) throttlePercent.textContent = `${Math.round(this.throttle)}%`;
    }
    
    updateSteeringDisplay() {
        const servoEl = document.getElementById('servoValue');
        const steeringMarker = document.getElementById('steeringMarker');
        
        if (servoEl) servoEl.textContent = `${this.steering.toFixed(1)}°`;
        
        // Rotate steering wheel indicator
        if (steeringMarker) {
            const rotation = (this.steering - 90);
            steeringMarker.style.transform = `rotate(${rotation}deg)`;
        }
    }
    
    // Check if joystick is currently being used
    isThrottleActive() {
        return this.throttleActive;
    }
    
    isSteeringActive() {
        return this.steeringActive;
    }
    
    // Get current values
    getThrottle() {
        return this.throttle;
    }
    
    getSteering() {
        return this.steering;
    }
    
    // Set values (for syncing with app state)
    setThrottle(value) {
        this.throttle = Math.max(0, Math.min(100, value));
        this.updateThrottleDisplay();
    }
    
    setSteering(value) {
        this.steering = Math.max(0, Math.min(180, value));
        this.updateSteeringDisplay();
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.joystickController = new DualJoystickController();
});
