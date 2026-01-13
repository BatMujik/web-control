/**
 * STM32 Dashboard - Live Telemetry Charts
 * Chart.js streaming graphs for ADC, temperatures, and IMU data
 */

class TelemetryCharts {
    constructor() {
        this.adcChart = null;
        this.tempChart = null;
        this.imuChart = null;
        
        this.maxDataPoints = 50;
        this.isRawMode = true;
        
        // Data buffers
        this.adcData = {
            labels: [],
            adc1: [],
            adc2: [],
            adc3: [],
            adc4: []
        };
        
        this.tempData = {
            labels: [],
            temp1: [],
            temp2: [],
            temp3: [],
            battery: []
        };
        
        this.imuData = {
            labels: [],
            accelX: [],
            accelY: [],
            accelZ: [],
            gyroX: [],
            gyroY: [],
            gyroZ: []
        };
        
        this.init();
    }
    
    init() {
        this.createAdcChart();
        this.createTempChart();
        this.createImuChart();
        
        // Register for sensor data updates
        if (typeof app !== 'undefined') {
            app.onSensorData.push(data => this.updateData(data));
        }
        
        console.log('[Charts] Initialized');
    }
    
    createAdcChart() {
        const ctx = document.getElementById('adcChart');
        if (!ctx) return;
        
        this.adcChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'ADC1',
                        data: [],
                        borderColor: '#00d4ff',
                        backgroundColor: 'rgba(0, 212, 255, 0.1)',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'ADC2',
                        data: [],
                        borderColor: '#ff00aa',
                        backgroundColor: 'rgba(255, 0, 170, 0.1)',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'ADC3',
                        data: [],
                        borderColor: '#00ff88',
                        backgroundColor: 'rgba(0, 255, 136, 0.1)',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'ADC4',
                        data: [],
                        borderColor: '#ffd700',
                        backgroundColor: 'rgba(255, 215, 0, 0.1)',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    }
                ]
            },
            options: this.getChartOptions('ADC Value', 0, 4096)
        });
    }
    
    createTempChart() {
        const ctx = document.getElementById('tempChart');
        if (!ctx) return;
        
        this.tempChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'Temp 1',
                        data: [],
                        borderColor: '#ff4444',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'Temp 2',
                        data: [],
                        borderColor: '#ff8c00',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'Temp 3',
                        data: [],
                        borderColor: '#ffd700',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'Battery %',
                        data: [],
                        borderColor: '#00ff88',
                        borderWidth: 2,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0,
                        yAxisID: 'y1'
                    }
                ]
            },
            options: {
                ...this.getChartOptions('Temperature (°C)', -20, 100),
                scales: {
                    x: {
                        display: false
                    },
                    y: {
                        position: 'left',
                        min: -20,
                        max: 100,
                        grid: {
                            color: 'rgba(255, 255, 255, 0.05)'
                        },
                        ticks: {
                            color: '#9ca3af',
                            font: { size: 10 }
                        }
                    },
                    y1: {
                        position: 'right',
                        min: 0,
                        max: 100,
                        grid: {
                            drawOnChartArea: false
                        },
                        ticks: {
                            color: '#00ff88',
                            font: { size: 10 },
                            callback: (value) => `${value}%`
                        }
                    }
                }
            }
        });
    }
    
    createImuChart() {
        const ctx = document.getElementById('imuChart');
        if (!ctx) return;
        
        this.imuChart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: [],
                datasets: [
                    {
                        label: 'Accel X',
                        data: [],
                        borderColor: '#ff4444',
                        borderWidth: 1.5,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'Accel Y',
                        data: [],
                        borderColor: '#00ff88',
                        borderWidth: 1.5,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'Accel Z',
                        data: [],
                        borderColor: '#00d4ff',
                        borderWidth: 1.5,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0
                    },
                    {
                        label: 'Gyro X',
                        data: [],
                        borderColor: '#ff00aa',
                        borderWidth: 1.5,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0,
                        hidden: true
                    },
                    {
                        label: 'Gyro Y',
                        data: [],
                        borderColor: '#ffd700',
                        borderWidth: 1.5,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0,
                        hidden: true
                    },
                    {
                        label: 'Gyro Z',
                        data: [],
                        borderColor: '#ff8c00',
                        borderWidth: 1.5,
                        fill: false,
                        tension: 0.3,
                        pointRadius: 0,
                        hidden: true
                    }
                ]
            },
            options: this.getChartOptions('IMU Value', -20000, 20000)
        });
    }
    
    getChartOptions(yLabel, yMin, yMax) {
        return {
            responsive: true,
            maintainAspectRatio: false,
            animation: {
                duration: 0
            },
            plugins: {
                legend: {
                    display: true,
                    position: 'top',
                    labels: {
                        color: '#9ca3af',
                        font: { size: 9 },
                        boxWidth: 12,
                        padding: 6
                    }
                }
            },
            scales: {
                x: {
                    display: false
                },
                y: {
                    min: yMin,
                    max: yMax,
                    grid: {
                        color: 'rgba(255, 255, 255, 0.05)'
                    },
                    ticks: {
                        color: '#9ca3af',
                        font: { size: 10 }
                    }
                }
            },
            interaction: {
                intersect: false,
                mode: 'index'
            }
        };
    }
    
    updateData(data) {
        const now = Date.now();
        this.isRawMode = data.is_raw;
        
        // Update chart title based on mode
        const titleEl = document.getElementById('tempChartTitle');
        if (titleEl) {
            titleEl.textContent = this.isRawMode ? 'Raw ADC Values' : 'Temperatures / Battery';
        }
        
        // Update ADC chart (always with ADC values in raw mode)
        if (this.isRawMode && this.adcChart) {
            this.adcData.labels.push(now);
            this.adcData.adc1.push(data.adc1 || 0);
            this.adcData.adc2.push(data.adc2 || 0);
            this.adcData.adc3.push(data.adc3 || 0);
            this.adcData.adc4.push(data.adc4 || 0);
            
            this.trimData(this.adcData);
            
            this.adcChart.data.labels = this.adcData.labels;
            this.adcChart.data.datasets[0].data = this.adcData.adc1;
            this.adcChart.data.datasets[1].data = this.adcData.adc2;
            this.adcChart.data.datasets[2].data = this.adcData.adc3;
            this.adcChart.data.datasets[3].data = this.adcData.adc4;
            this.adcChart.update('none');
        }
        
        // Update temp/battery chart (in calculated mode)
        if (!this.isRawMode && this.tempChart) {
            this.tempData.labels.push(now);
            this.tempData.temp1.push((data.temp1 || 0) / 10);
            this.tempData.temp2.push((data.temp2 || 0) / 10);
            this.tempData.temp3.push((data.temp3 || 0) / 10);
            this.tempData.battery.push(data.battery || 0);
            
            this.trimData(this.tempData);
            
            this.tempChart.data.labels = this.tempData.labels;
            this.tempChart.data.datasets[0].data = this.tempData.temp1;
            this.tempChart.data.datasets[1].data = this.tempData.temp2;
            this.tempChart.data.datasets[2].data = this.tempData.temp3;
            this.tempChart.data.datasets[3].data = this.tempData.battery;
            this.tempChart.update('none');
        }
        
        // Update IMU chart (always in raw mode)
        if (this.isRawMode && this.imuChart) {
            this.imuData.labels.push(now);
            this.imuData.accelX.push(data.accel_x || 0);
            this.imuData.accelY.push(data.accel_y || 0);
            this.imuData.accelZ.push(data.accel_z || 0);
            this.imuData.gyroX.push(data.gyro_x || 0);
            this.imuData.gyroY.push(data.gyro_y || 0);
            this.imuData.gyroZ.push(data.gyro_z || 0);
            
            this.trimData(this.imuData);
            
            this.imuChart.data.labels = this.imuData.labels;
            this.imuChart.data.datasets[0].data = this.imuData.accelX;
            this.imuChart.data.datasets[1].data = this.imuData.accelY;
            this.imuChart.data.datasets[2].data = this.imuData.accelZ;
            this.imuChart.data.datasets[3].data = this.imuData.gyroX;
            this.imuChart.data.datasets[4].data = this.imuData.gyroY;
            this.imuChart.data.datasets[5].data = this.imuData.gyroZ;
            this.imuChart.update('none');
        }
    }
    
    trimData(dataObj) {
        // Keep only the last maxDataPoints
        if (dataObj.labels.length > this.maxDataPoints) {
            dataObj.labels.shift();
            Object.keys(dataObj).forEach(key => {
                if (key !== 'labels' && Array.isArray(dataObj[key])) {
                    dataObj[key].shift();
                }
            });
        }
    }
}

// Initialize when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.charts = new TelemetryCharts();
});

