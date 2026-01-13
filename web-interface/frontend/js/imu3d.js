/**
 * STM32 Dashboard - 3D IMU Visualization
 * Three.js rotating cube showing pitch/roll/yaw orientation
 */

class IMU3DVisualization {
    constructor() {
        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.cube = null;
        this.container = null;
        
        // Current orientation (in degrees)
        this.pitch = 0;
        this.roll = 0;
        this.yaw = 0;
        
        // Smoothing
        this.targetPitch = 0;
        this.targetRoll = 0;
        this.targetYaw = 0;
        this.smoothing = 0.15;
        
        this.init();
    }
    
    init() {
        this.container = document.getElementById('imu3dContainer');
        if (!this.container || typeof THREE === 'undefined') {
            console.error('[IMU3D] Container or Three.js not found');
            return;
        }
        
        this.setupScene();
        this.createCube();
        this.createAxesHelper();
        this.createGridHelper();
        this.animate();
        
        // Handle resize
        window.addEventListener('resize', () => this.onResize());
        
        // Register for sensor data updates
        if (typeof app !== 'undefined') {
            app.onSensorData.push(data => this.updateOrientation(data));
        }
        
        console.log('[IMU3D] Initialized');
    }
    
    setupScene() {
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        
        // Scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x0a0e17);
        
        // Camera
        this.camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 1000);
        this.camera.position.set(3, 2, 3);
        this.camera.lookAt(0, 0, 0);
        
        // Renderer
        this.renderer = new THREE.WebGLRenderer({ antialias: true });
        this.renderer.setSize(width, height);
        this.renderer.setPixelRatio(window.devicePixelRatio);
        this.container.appendChild(this.renderer.domElement);
        
        // Lighting
        const ambientLight = new THREE.AmbientLight(0x404040, 0.5);
        this.scene.add(ambientLight);
        
        const directionalLight = new THREE.DirectionalLight(0xffffff, 1);
        directionalLight.position.set(5, 5, 5);
        this.scene.add(directionalLight);
        
        const backLight = new THREE.DirectionalLight(0x00d4ff, 0.3);
        backLight.position.set(-3, -3, -3);
        this.scene.add(backLight);
    }
    
    createCube() {
        // Create a colored cube representing the IMU orientation
        const geometry = new THREE.BoxGeometry(1.5, 0.3, 2);
        
        // Different colors for each face
        const materials = [
            new THREE.MeshPhongMaterial({ color: 0xff4444 }), // Right - Red
            new THREE.MeshPhongMaterial({ color: 0xff8888 }), // Left - Light Red
            new THREE.MeshPhongMaterial({ color: 0x00ff88 }), // Top - Green
            new THREE.MeshPhongMaterial({ color: 0x008844 }), // Bottom - Dark Green
            new THREE.MeshPhongMaterial({ color: 0x00d4ff }), // Front - Cyan
            new THREE.MeshPhongMaterial({ color: 0x0088aa }), // Back - Dark Cyan
        ];
        
        this.cube = new THREE.Mesh(geometry, materials);
        this.scene.add(this.cube);
        
        // Add arrow pointing forward (direction indicator)
        const arrowGeometry = new THREE.ConeGeometry(0.15, 0.4, 8);
        const arrowMaterial = new THREE.MeshPhongMaterial({ color: 0xff00aa });
        const arrow = new THREE.Mesh(arrowGeometry, arrowMaterial);
        arrow.position.set(0, 0.25, -0.9);
        arrow.rotation.x = -Math.PI / 2;
        this.cube.add(arrow);
        
        // Add edge lines for better visibility
        const edges = new THREE.EdgesGeometry(geometry);
        const line = new THREE.LineSegments(
            edges,
            new THREE.LineBasicMaterial({ color: 0xffffff, linewidth: 2 })
        );
        this.cube.add(line);
    }
    
    createAxesHelper() {
        // Create fixed world axes
        const axesGroup = new THREE.Group();
        
        // X axis (Red)
        const xGeom = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(2, 0, 0)
        ]);
        const xLine = new THREE.Line(xGeom, new THREE.LineBasicMaterial({ color: 0xff4444 }));
        axesGroup.add(xLine);
        
        // Y axis (Green)
        const yGeom = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 2, 0)
        ]);
        const yLine = new THREE.Line(yGeom, new THREE.LineBasicMaterial({ color: 0x00ff88 }));
        axesGroup.add(yLine);
        
        // Z axis (Blue/Cyan)
        const zGeom = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(0, 0, 0),
            new THREE.Vector3(0, 0, 2)
        ]);
        const zLine = new THREE.Line(zGeom, new THREE.LineBasicMaterial({ color: 0x00d4ff }));
        axesGroup.add(zLine);
        
        // North indicator
        const northGeom = new THREE.ConeGeometry(0.1, 0.3, 8);
        const northMat = new THREE.MeshPhongMaterial({ color: 0xff0000 });
        const north = new THREE.Mesh(northGeom, northMat);
        north.position.set(0, 0, 2.2);
        north.rotation.x = Math.PI / 2;
        axesGroup.add(north);
        
        this.scene.add(axesGroup);
    }
    
    createGridHelper() {
        // Ground grid
        const grid = new THREE.GridHelper(6, 12, 0x333344, 0x222233);
        grid.position.y = -1;
        this.scene.add(grid);
    }
    
    updateOrientation(data) {
        // Convert from STM32 data format
        // Values are in 0.1 degrees from sensor fusion
        if (data.is_raw) {
            // In raw mode, compute approximate angles from accelerometer
            // This is just for visualization when calculated data isn't available
            const ax = data.accel_x || 0;
            const ay = data.accel_y || 0;
            const az = data.accel_z || 16384;
            
            this.targetPitch = Math.atan2(-ax, Math.sqrt(ay * ay + az * az)) * 180 / Math.PI;
            this.targetRoll = Math.atan2(ay, az) * 180 / Math.PI;
            
            // Use magnetometer for yaw if available
            const mx = data.mag_x || 0;
            const my = data.mag_y || 0;
            this.targetYaw = Math.atan2(my, mx) * 180 / Math.PI;
        } else {
            // Calculated mode: use fused angles (in 0.1 degrees)
            this.targetPitch = (data.pitch || 0) / 10;
            this.targetRoll = (data.roll || 0) / 10;
            this.targetYaw = (data.yaw || 0) / 10;
        }
        
        // Update display values
        this.updateDisplayValues();
    }
    
    updateDisplayValues() {
        const pitchEl = document.getElementById('pitchValue');
        const rollEl = document.getElementById('rollValue');
        const yawEl = document.getElementById('yawValue');
        
        if (pitchEl) pitchEl.textContent = `${this.pitch.toFixed(1)}°`;
        if (rollEl) rollEl.textContent = `${this.roll.toFixed(1)}°`;
        if (yawEl) yawEl.textContent = `${this.yaw.toFixed(1)}°`;
    }
    
    animate() {
        requestAnimationFrame(() => this.animate());
        
        // Smooth interpolation to target values
        this.pitch += (this.targetPitch - this.pitch) * this.smoothing;
        this.roll += (this.targetRoll - this.roll) * this.smoothing;
        
        // Handle yaw wraparound for smooth animation
        let yawDiff = this.targetYaw - this.yaw;
        if (yawDiff > 180) yawDiff -= 360;
        if (yawDiff < -180) yawDiff += 360;
        this.yaw += yawDiff * this.smoothing;
        
        // Apply rotation to cube
        if (this.cube) {
            // Convert degrees to radians
            // Note: Three.js uses Y-up coordinate system
            // Pitch = rotation around X axis
            // Roll = rotation around Z axis
            // Yaw = rotation around Y axis
            const pitchRad = this.pitch * Math.PI / 180;
            const rollRad = this.roll * Math.PI / 180;
            const yawRad = -this.yaw * Math.PI / 180; // Negative for correct direction
            
            // Apply rotations in correct order (YXZ for typical IMU convention)
            this.cube.rotation.set(0, 0, 0);
            this.cube.rotateY(yawRad);
            this.cube.rotateX(pitchRad);
            this.cube.rotateZ(rollRad);
        }
        
        this.renderer.render(this.scene, this.camera);
    }
    
    onResize() {
        if (!this.container) return;
        
        const width = this.container.clientWidth;
        const height = this.container.clientHeight;
        
        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height);
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.imu3d = new IMU3DVisualization();
});

