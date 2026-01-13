/**
 * STM32 Dashboard - Virtual Joystick Controller
 * Uses nipple.js for touch/mouse joystick control
 */

class JoystickController {
    constructor() {
        this.joystick = null;
        this.esc = 0;
        this.servo = 90;
        this.active = false;
        
        this.init();
    }
    
    init() {
        const zone = document.getElementById('joystickZone');
        if (!zone || typeof nipplejs === 'undefined') {
            console.error('[Joystick] Zone or nipplejs not found');
            return;
        }
        
        // Create nipple.js joystick
        this.joystick = nipplejs.create({
            zone: zone,
            mode: 'static',
            position: { left: '50%', top: '50%' },
            color: '#00d4ff',
            size: 120,
            restOpacity: 0.75,
            fadeTime: 100
        });
        
        // Event handlers
        this.joystick.on('start', () => {
            this.active = true;
        });
        
        this.joystick.on('move', (evt, data) => {
            this.handleMove(data);
        });
        
        this.joystick.on('end', () => {
            this.active = false;
            // Dead-man switch: return ESC to 0 when released
            this.esc = 0;
            this.servo = 90; // Center servo
            this.sendValues();
            this.updateDisplay();
        });
        
        console.log('[Joystick] Initialized');
    }
    
    handleMove(data) {
        if (!data.vector) return;
        
        // X axis: Servo angle (0-180 degrees)
        // -1 (left) = 0°, 0 (center) = 90°, +1 (right) = 180°
        const x = data.vector.x; // -1 to 1
        this.servo = 90 + (x * 90); // 0 to 180
        
        // Y axis: ESC speed (0-100%)
        // Only forward (up) controls ESC, down is 0
        // +1 (up) = 100%, 0 (center) = 0%, -1 (down) = 0%
        const y = data.vector.y; // -1 to 1
        this.esc = Math.max(0, y * 100); // 0 to 100, no reverse
        
        // Clamp values
        this.esc = Math.max(0, Math.min(100, this.esc));
        this.servo = Math.max(0, Math.min(180, this.servo));
        
        this.sendValues();
        this.updateDisplay();
    }
    
    sendValues() {
        if (typeof app !== 'undefined') {
            app.setEscServo(this.esc, this.servo);
        }
    }
    
    updateDisplay() {
        const escEl = document.getElementById('escValue');
        const servoEl = document.getElementById('servoValue');
        
        if (escEl) escEl.textContent = `${this.esc.toFixed(1)}%`;
        if (servoEl) servoEl.textContent = `${this.servo.toFixed(1)}°`;
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.joystickController = new JoystickController();
});

