/**
 * RC Car Dashboard - Dual Joystick Controller
 * Left joystick: Throttle (vertical only)
 * Right joystick: Steering (horizontal only)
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
        
        // Create Throttle Joystick (Left - Vertical only)
        if (throttleZone) {
            this.throttleJoystick = nipplejs.create({
                zone: throttleZone,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: '#00ff88',  // Green for throttle
                size: 100,
                lockY: false,
                lockX: true,  // Lock horizontal movement
                restOpacity: 0.75,
                fadeTime: 100
            });
            
            this.throttleJoystick.on('start', () => {
                this.throttleActive = true;
            });
            
            this.throttleJoystick.on('move', (evt, data) => {
                this.handleThrottleMove(data);
            });
            
            this.throttleJoystick.on('end', () => {
                this.throttleActive = false;
                // Throttle will decay in app.js physics loop
            });
            
            console.log('[Joystick] Throttle joystick initialized');
        }
        
        // Create Steering Joystick (Right - Horizontal only)
        if (steeringZone) {
            this.steeringJoystick = nipplejs.create({
                zone: steeringZone,
                mode: 'static',
                position: { left: '50%', top: '50%' },
                color: '#00d4ff',  // Cyan for steering
                size: 100,
                lockX: false,
                lockY: true,  // Lock vertical movement
                restOpacity: 0.75,
                fadeTime: 100
            });
            
            this.steeringJoystick.on('start', () => {
                this.steeringActive = true;
            });
            
            this.steeringJoystick.on('move', (evt, data) => {
                this.handleSteeringMove(data);
            });
            
            this.steeringJoystick.on('end', () => {
                this.steeringActive = false;
                // Steering will spring back in app.js physics loop
            });
            
            console.log('[Joystick] Steering joystick initialized');
        }
    }
    
    handleThrottleMove(data) {
        if (!data.vector) return;
        
        // Y axis: Throttle (0-100%)
        // +1 (up) = 100%, 0 (center) = 0%, -1 (down) = 0%
        const y = data.vector.y;
        this.throttle = Math.max(0, y * 100);
        this.throttle = Math.max(0, Math.min(100, this.throttle));
        
        // Update app with new throttle target
        if (typeof app !== 'undefined') {
            app.setThrottleTarget(this.throttle);
        }
        
        this.updateThrottleDisplay();
    }
    
    handleSteeringMove(data) {
        if (!data.vector) return;
        
        // X axis: Steering angle (0-180 degrees)
        // -1 (left) = 0°, 0 (center) = 90°, +1 (right) = 180°
        const x = data.vector.x;
        this.steering = 90 + (x * 90);
        this.steering = Math.max(0, Math.min(180, this.steering));
        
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
            // Convert 0-180 to -90 to +90 rotation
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
