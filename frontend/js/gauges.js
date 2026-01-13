/**
 * STM32 Dashboard - Gauges and Compass
 * Compass dial and pitch/roll arc gauges
 */

class GaugesController {
    constructor() {
        // Current values
        this.pitch = 0;
        this.roll = 0;
        this.yaw = 0;
        
        // Smoothing
        this.targetPitch = 0;
        this.targetRoll = 0;
        this.targetYaw = 0;
        this.smoothing = 0.2;
        
        this.init();
    }
    
    init() {
        // Register for sensor data updates
        if (typeof app !== 'undefined') {
            app.onSensorData.push(data => this.updateValues(data));
        }
        
        // Start animation loop
        this.animate();
        
        console.log('[Gauges] Initialized');
    }
    
    updateValues(data) {
        if (data.is_raw) {
            // Compute approximate angles from raw accelerometer data
            const ax = data.accel_x || 0;
            const ay = data.accel_y || 0;
            const az = data.accel_z || 16384;
            
            this.targetPitch = Math.atan2(-ax, Math.sqrt(ay * ay + az * az)) * 180 / Math.PI;
            this.targetRoll = Math.atan2(ay, az) * 180 / Math.PI;
            
            // Compute heading from magnetometer
            const mx = data.mag_x || 0;
            const my = data.mag_y || 0;
            let heading = Math.atan2(my, mx) * 180 / Math.PI;
            if (heading < 0) heading += 360;
            this.targetYaw = heading;
        } else {
            // Use calculated values (in 0.1 degrees)
            this.targetPitch = (data.pitch || 0) / 10;
            this.targetRoll = (data.roll || 0) / 10;
            this.targetYaw = (data.yaw || 0) / 10;
        }
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Smooth interpolation
        this.pitch += (this.targetPitch - this.pitch) * this.smoothing;
        this.roll += (this.targetRoll - this.roll) * this.smoothing;
        
        // Handle yaw wraparound
        let yawDiff = this.targetYaw - this.yaw;
        if (yawDiff > 180) yawDiff -= 360;
        if (yawDiff < -180) yawDiff += 360;
        this.yaw += yawDiff * this.smoothing;
        if (this.yaw < 0) this.yaw += 360;
        if (this.yaw >= 360) this.yaw -= 360;
        
        this.updateCompass();
        this.updatePitchGauge();
        this.updateRollGauge();
    }
    
    updateCompass() {
        const needle = document.getElementById('compassNeedle');
        const heading = document.getElementById('compassHeading');
        
        if (needle) {
            // Needle points to magnetic north, so rotate opposite to yaw
            needle.style.transform = `translate(-50%, -100%) rotate(${-this.yaw}deg)`;
        }
        
        if (heading) {
            heading.textContent = `${Math.round(this.yaw)}° ${this.getCardinal(this.yaw)}`;
        }
    }
    
    updatePitchGauge() {
        const arc = document.getElementById('pitchArc');
        const value = document.getElementById('pitchGaugeValue');
        
        if (arc) {
            const path = this.calculateArcPath(this.pitch, -90, 90);
            arc.setAttribute('d', path);
        }
        
        if (value) {
            value.textContent = `${this.pitch.toFixed(1)}°`;
        }
    }
    
    updateRollGauge() {
        const arc = document.getElementById('rollArc');
        const value = document.getElementById('rollGaugeValue');
        
        if (arc) {
            const path = this.calculateArcPath(this.roll, -90, 90);
            arc.setAttribute('d', path);
        }
        
        if (value) {
            value.textContent = `${this.roll.toFixed(1)}°`;
        }
    }
    
    calculateArcPath(angle, minAngle, maxAngle) {
        // Map angle to arc position
        // Arc spans from left (180°) to right (0°) in SVG coordinates
        const clampedAngle = Math.max(minAngle, Math.min(maxAngle, angle));
        
        // Center point of the arc
        const cx = 100;
        const cy = 100;
        const radius = 80;
        
        // Start angle is at center (top of arc = 0° pitch/roll)
        const startAngle = 180; // Start from center-top of arc
        
        // Calculate end angle based on pitch/roll value
        // Positive values go right, negative go left
        const arcAngle = (clampedAngle / 90) * 90; // Map -90..90 to -90..90 degrees of arc
        const endAngle = startAngle - arcAngle;
        
        // Convert to radians
        const startRad = (startAngle * Math.PI) / 180;
        const endRad = (endAngle * Math.PI) / 180;
        
        // Calculate arc points
        const x1 = cx + radius * Math.cos(startRad);
        const y1 = cy - radius * Math.sin(startRad);
        const x2 = cx + radius * Math.cos(endRad);
        const y2 = cy - radius * Math.sin(endRad);
        
        // Determine arc direction
        const largeArc = Math.abs(arcAngle) > 90 ? 1 : 0;
        const sweep = arcAngle >= 0 ? 1 : 0;
        
        return `M ${x1} ${y1} A ${radius} ${radius} 0 ${largeArc} ${sweep} ${x2} ${y2}`;
    }
    
    getCardinal(degrees) {
        const directions = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
        const index = Math.round(degrees / 45) % 8;
        return directions[index];
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.gauges = new GaugesController();
});

