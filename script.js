// ==================== CÓDIGO COMPLETO ====================
        const canvas = document.getElementById('gameCanvas');
        const ctx = canvas.getContext('2d');

        canvas.width = window.innerWidth;
        canvas.height = window.innerHeight;

        // ========== SISTEMA DE ÁUDIO ==========
        let audioCtx = null;
        let engineOscillator = null, engineGain = null, engineFilter = null;
        let accelerationNoise = null, accelerationGain = null;
        let brakeNoise = null, brakeGain = null;
        let damageOscillator = null, damageGain = null, damageLFO = null, damageFilter = null;
        let gearShiftOscillator = null, gearShiftGain = null;
        let audioInitialized = false;
        let targetFrequency = 50, currentFrequency = 50;
        let isAccelerating = false, isBraking = false;

        function initAudio() {
            if (audioInitialized) return;
            try {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                engineOscillator = audioCtx.createOscillator();
                engineOscillator.type = 'sawtooth';
                engineOscillator.frequency.value = 50;
                engineFilter = audioCtx.createBiquadFilter();
                engineFilter.type = 'lowpass';
                engineFilter.frequency.value = 800;
                engineFilter.Q.value = 1;
                engineGain = audioCtx.createGain();
                engineGain.gain.value = 0.15;
                engineOscillator.connect(engineFilter);
                engineFilter.connect(engineGain);
                engineGain.connect(audioCtx.destination);
                engineOscillator.start();

                // buffer para ruído
                const bufferSize = audioCtx.sampleRate * 2;
                const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
                const data = buffer.getChannelData(0);
                for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

                accelerationNoise = audioCtx.createBufferSource();
                accelerationNoise.buffer = buffer;
                accelerationNoise.loop = true;
                const accelFilter = audioCtx.createBiquadFilter();
                accelFilter.type = 'bandpass';
                accelFilter.frequency.value = 1000;
                accelFilter.Q.value = 2;
                accelerationGain = audioCtx.createGain();
                accelerationGain.gain.value = 0;
                accelerationNoise.connect(accelFilter);
                accelFilter.connect(accelerationGain);
                accelerationGain.connect(audioCtx.destination);
                accelerationNoise.start();

                brakeNoise = audioCtx.createBufferSource();
                brakeNoise.buffer = buffer;
                brakeNoise.loop = true;
                const brakeFilter = audioCtx.createBiquadFilter();
                brakeFilter.type = 'lowpass';
                brakeFilter.frequency.value = 200;
                brakeGain = audioCtx.createGain();
                brakeGain.gain.value = 0;
                brakeNoise.connect(brakeFilter);
                brakeFilter.connect(brakeGain);
                brakeGain.connect(audioCtx.destination);
                brakeNoise.start();

                damageOscillator = audioCtx.createOscillator();
                damageOscillator.type = 'square';
                damageOscillator.frequency.value = 80;
                damageLFO = audioCtx.createOscillator();
                damageLFO.type = 'sawtooth';
                damageLFO.frequency.value = 5;
                const lfoGain = audioCtx.createGain();
                lfoGain.gain.value = 50;
                damageLFO.connect(lfoGain);
                lfoGain.connect(damageOscillator.frequency);
                damageFilter = audioCtx.createBiquadFilter();
                damageFilter.type = 'bandpass';
                damageFilter.frequency.value = 400;
                damageFilter.Q.value = 5;
                damageGain = audioCtx.createGain();
                damageGain.gain.value = 0;
                damageOscillator.connect(damageFilter);
                damageFilter.connect(damageGain);
                damageGain.connect(audioCtx.destination);
                damageOscillator.start();
                damageLFO.start();

                gearShiftOscillator = audioCtx.createOscillator();
                gearShiftOscillator.type = 'sine';
                gearShiftOscillator.frequency.value = 0;
                gearShiftGain = audioCtx.createGain();
                gearShiftGain.gain.value = 0;
                gearShiftOscillator.connect(gearShiftGain);
                gearShiftGain.connect(audioCtx.destination);
                gearShiftOscillator.start();

                audioInitialized = true;
                document.getElementById('audioIndicator').classList.remove('hidden');
            } catch (e) {
                console.log('Áudio não suportado ou bloqueado:', e);
            }
        }

        function playGearShiftSound(up) {
            if (!audioInitialized || !audioCtx) return;
            const now = audioCtx.currentTime;
            const freq = up ? 800 : 400;
            gearShiftOscillator.frequency.setValueAtTime(freq, now);
            gearShiftOscillator.frequency.exponentialRampToValueAtTime(up ? 1200 : 200, now + 0.15);
            gearShiftGain.gain.setValueAtTime(0.1, now);
            gearShiftGain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
        }

        function updateEngineSound() {
            if (!audioInitialized || !audioCtx) return;
            const normalizedSpeed = Math.abs(speed) / maxSpeed;
            const rpmFactor = getRPMFactor();
            targetFrequency = 50 + (normalizedSpeed * 150 * rpmFactor);
            currentFrequency += (targetFrequency - currentFrequency) * 0.1;
            engineOscillator.frequency.setValueAtTime(currentFrequency, audioCtx.currentTime);
            const volume = 0.1 + (normalizedSpeed * 0.15);
            engineGain.gain.setValueAtTime(volume, audioCtx.currentTime);

            if (accelerationGain) {
                if (keys.up && !isAccelerating) {
                    isAccelerating = true;
                    accelerationGain.gain.linearRampToValueAtTime(0.1, audioCtx.currentTime + 0.1);
                } else if (!keys.up && isAccelerating) {
                    isAccelerating = false;
                    accelerationGain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.3);
                }
            }
            if (brakeGain) {
                if (keys.down && !isBraking) {
                    isBraking = true;
                    brakeGain.gain.linearRampToValueAtTime(0.08, audioCtx.currentTime + 0.1);
                } else if (!keys.down && isBraking) {
                    isBraking = false;
                    brakeGain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.5);
                }
            }
            if (damageGain && damageLFO) {
                if (lives === 1 && carDamaged) {
                    const damageIntensity = 0.05 + (normalizedSpeed * 0.1);
                    damageGain.gain.setValueAtTime(damageIntensity, audioCtx.currentTime);
                    damageLFO.frequency.setValueAtTime(3 + (normalizedSpeed * 7), audioCtx.currentTime);
                } else {
                    damageGain.gain.setValueAtTime(0, audioCtx.currentTime);
                }
            }
        }

        function stopEngineSound() {
            if (!audioInitialized) return;
            try {
                engineOscillator?.stop();
                accelerationNoise?.stop();
                brakeNoise?.stop();
                damageOscillator?.stop();
                damageLFO?.stop();
                gearShiftOscillator?.stop();
                audioCtx?.close();
            } catch (e) {}
            audioInitialized = false;
            document.getElementById('audioIndicator').classList.add('hidden');
        }

        // ========== CÂMBIO ==========
        let currentGear = 0;
        const gearRatios = {
            '-1': { minSpeed: -50, maxSpeed: 0, accelMult: 0.5 },
            '0':  { minSpeed: 0, maxSpeed: 0, accelMult: 0 },
            '1':  { minSpeed: 0, maxSpeed: 60, accelMult: 1.5 },
            '2':  { minSpeed: 40, maxSpeed: 120, accelMult: 1.2 },
            '3':  { minSpeed: 100, maxSpeed: 200, accelMult: 1.0 },
            '4':  { minSpeed: 180, maxSpeed: 300, accelMult: 0.9 },
            '5':  { minSpeed: 280, maxSpeed: 400, accelMult: 0.8 }
        };
        let rpm = 800, maxRPM = 8000, shiftCooldown = 0;

        function shiftUp() {
            if (shiftCooldown > 0 || currentGear >= 5) return;
            currentGear++;
            shiftCooldown = 0.3;
            playGearShiftSound(true);
            updateGearDisplay();
            showPowerupIndicator(`MARCHA ${gearRatios[currentGear]?.name || currentGear}!`, '#00ff00');
        }
        function shiftDown() {
            if (shiftCooldown > 0 || currentGear <= -1) return;
            currentGear--;
            shiftCooldown = 0.3;
            playGearShiftSound(false);
            updateGearDisplay();
            const msg = currentGear === 0 ? 'NEUTRO!' : currentGear === -1 ? 'RÉ!' : `MARCHA ${currentGear}!`;
            const color = currentGear === 0 ? '#ffff00' : currentGear === -1 ? '#ff0000' : '#00ff00';
            showPowerupIndicator(msg, color);
        }
        function updateGearDisplay() {
            const items = document.querySelectorAll('.gear-item');
            items.forEach(item => {
                const gear = parseInt(item.dataset.gear);
                item.classList.remove('active', 'inactive', 'neutral', 'gear-shift-animation');
                if (gear === currentGear) {
                    item.classList.add('active', 'gear-shift-animation');
                    if (gear === 0) item.classList.add('neutral');
                } else {
                    item.classList.add('inactive');
                    if (gear === 0) item.classList.add('neutral');
                }
            });
        }
        function getGearMultiplier() {
            if (currentGear === 0) return 0;
            if (currentGear === -1) return -0.3;
            return gearRatios[currentGear]?.accelMult || 0;
        }
        function getRPMFactor() {
            if (currentGear === 0) return 0.5;
            if (currentGear === -1) return 0.3 + (Math.abs(speed) / 50) * 0.5;
            const info = gearRatios[currentGear];
            if (!info) return 1;
            const gearRange = info.maxSpeed - info.minSpeed;
            const speedInGear = Math.max(0, speed - info.minSpeed);
            const normalized = Math.min(1, speedInGear / gearRange);
            if (normalized > 0.9) return 1.5 + (normalized - 0.9) * 5;
            if (normalized < 0.2) return 0.8 + normalized;
            return 0.8 + normalized * 0.4;
        }
        function updateRPM() {
            let targetRPM;
            if (currentGear === 0) {
                targetRPM = Math.max(800, rpm * 0.95);
            } else if (currentGear === -1) {
                targetRPM = 1000 + (Math.abs(speed) / 50) * 3000;
            } else {
                const info = gearRatios[currentGear];
                const gearRange = info.maxSpeed - info.minSpeed;
                const speedInGear = Math.max(0, speed - info.minSpeed);
                const normalized = Math.min(1, speedInGear / gearRange);
                targetRPM = 1000 + normalized * 7000;
            }
            rpm += (targetRPM - rpm) * 0.05;
            rpm = Math.max(800, Math.min(maxRPM, rpm));

            const rpmPercent = (rpm / maxRPM) * 100;
            document.getElementById('rpmBar').style.width = rpmPercent + '%';
            document.getElementById('rpmText').textContent = Math.floor(rpm) + ' RPM';
            document.getElementById('gearRpmBar').style.width = rpmPercent + '%';
            document.getElementById('rpmBar').style.boxShadow = rpm > 7000 && currentGear < 5 ? '0 0 20px #ff0000' : '0 0 10px rgba(255,0,0,0.5)';
        }

        // ========== ESTADO DO JOGO ==========
        let gameRunning = false, gameTime = 0, distance = 0, speed = 0;
        const maxSpeed = 400, acceleration = 2;
        let combo = 1, wantedLevel = 1, lastTime = 0;
        let lives = 3, maxLives = 5;
        let nitroAmount = 100, maxNitro = 100, nitroActive = false, nitroBoost = 150;
        let shieldActive = false, shieldTime = 0, maxShieldTime = 30;
        let lastHeartSpawn = 0, heartSpawnInterval = 90;
        let lastShieldSpawn = 0, shieldSpawnInterval = 45;
        let carDamaged = false, damagedParts = [];
        let flyingParts = [], repairTool = null;
        let slowMotionActive = false, slowMotionTime = 0, maxSlowMotionTime = 5;
        const player = {
            x: canvas.width / 2,
            y: canvas.height - 200,
            width: 60,
            height: 100,
            speedX: 0,
            maxSpeedX: 8,
            friction: 0.9,
            color: '#ff0040',
            invulnerable: false,
            invulnerableTime: 0,
            missingParts: { door: false, tire: false, bumper: false, roof: false }
        };
        let obstacles = [], particles = [], powerups = [], roadMarkers = [];
        const keys = { left: false, right: false, up: false, down: false, space: false, q: false, e: false };

        window.addEventListener('keydown', (e) => {
            if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = true;
            if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = true;
            if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = true;
            if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = true;
            if (e.key === ' ') { keys.space = true; e.preventDefault(); }
            if (e.key === 'q' || e.key === 'Q') { if (!keys.q) shiftUp(); keys.q = true; }
            if (e.key === 'e' || e.key === 'E') { if (!keys.e) shiftDown(); keys.e = true; }
        });
        window.addEventListener('keyup', (e) => {
            if (e.key === 'ArrowLeft' || e.key === 'a' || e.key === 'A') keys.left = false;
            if (e.key === 'ArrowRight' || e.key === 'd' || e.key === 'D') keys.right = false;
            if (e.key === 'ArrowUp' || e.key === 'w' || e.key === 'W') keys.up = false;
            if (e.key === 'ArrowDown' || e.key === 's' || e.key === 'S') keys.down = false;
            if (e.key === ' ') { keys.space = false; e.preventDefault(); }
            if (e.key === 'q' || e.key === 'Q') keys.q = false;
            if (e.key === 'e' || e.key === 'E') keys.e = false;
        });
        window.addEventListener('resize', () => {
            canvas.width = window.innerWidth;
            canvas.height = window.innerHeight;
            player.y = canvas.height - 200;
        });

        // Classes
        class Obstacle {
            constructor() {
                this.width = 50; this.height = 90;
                this.x = Math.random() * (canvas.width - 200) + 100;
                this.y = -100;
                this.speed = Math.random() * 1.5 + 1.5 + (wantedLevel * 0.3);
                this.type = Math.random() > 0.7 ? 'police' : 'traffic';
                this.color = this.type === 'police' ? '#0040ff' : ['#ffff00','#ffffff','#808080'][Math.floor(Math.random()*3)];
            }
            update(deltaTime) {
                this.y += (this.speed + Math.abs(speed) * 0.1) * (slowMotionActive ? 0.3 : 1);
            }
            draw() {
                ctx.fillStyle = 'rgba(0,0,0,0.5)';
                ctx.fillRect(this.x+5, this.y+5, this.width, this.height);
                ctx.fillStyle = this.color;
                ctx.fillRect(this.x, this.y, this.width, this.height);
                ctx.fillStyle = '#333';
                ctx.fillRect(this.x+5, this.y+20, this.width-10, 30);
                if (this.type === 'police') {
                    const flash = Math.sin(Date.now() * 0.01) > 0;
                    ctx.fillStyle = flash ? '#ff0000' : '#0000ff';
                    ctx.fillRect(this.x+5, this.y-5, 15, 5);
                    ctx.fillStyle = flash ? '#0000ff' : '#ff0000';
                    ctx.fillRect(this.x+30, this.y-5, 15, 5);
                    ctx.fillStyle = 'white'; ctx.font = '10px Arial';
                    ctx.fillText('POLICE', this.x+5, this.y+50);
                }
                ctx.fillStyle = '#111';
                ctx.fillRect(this.x-2, this.y+10, 4, 15);
                ctx.fillRect(this.x+this.width-2, this.y+10, 4, 15);
                ctx.fillRect(this.x-2, this.y+65, 4, 15);
                ctx.fillRect(this.x+this.width-2, this.y+65, 4, 15);
            }
        }

        class PowerUp {
            constructor(type) {
                this.type = type;
                this.width = 40; this.height = 40;
                this.x = Math.random() * (canvas.width - 200) + 100;
                this.y = -50;
                this.speed = 3;
                this.bobOffset = Math.random() * Math.PI * 2;
                this.rotation = 0;
            }
            update(deltaTime) {
                const ts = slowMotionActive ? 0.3 : 1;
                this.y += (this.speed + Math.abs(speed) * 0.05) * ts;
                this.bobOffset += 0.1 * ts;
                this.rotation += 0.05 * ts;
            }
            draw() {
                const bobY = Math.sin(this.bobOffset) * 5;
                ctx.save();
                ctx.translate(this.x + this.width/2, this.y + this.height/2 + bobY);
                ctx.rotate(this.rotation);
                ctx.shadowBlur = 20;
                ctx.font = '30px Arial';
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                if (this.type === 'heart') { ctx.shadowColor = '#ff0040'; ctx.fillStyle = '#ff0040'; ctx.fillText('❤️', 0, 0); }
                else if (this.type === 'shield') { ctx.shadowColor = '#00ffff'; ctx.fillStyle = '#00ffff'; ctx.fillText('🛡️', 0, 0); }
                else if (this.type === 'nitro') { ctx.shadowColor = '#ff6600'; ctx.fillStyle = '#ff6600'; ctx.fillText('⚡', 0, 0); }
                ctx.restore();
                ctx.shadowBlur = 0;
            }
        }

        class RepairTool {
            constructor() {
                this.width = 50; this.height = 50;
                this.x = Math.random() * (canvas.width - 200) + 100;
                this.y = -50;
                this.speed = 3;
                this.bobOffset = Math.random() * Math.PI * 2;
                this.rotation = 0;
                this.collected = false;
            }
            update(deltaTime) {
                const ts = slowMotionActive ? 0.3 : 1;
                this.y += (this.speed + Math.abs(speed) * 0.05) * ts;
                this.bobOffset += 0.1 * ts;
                this.rotation += 0.05 * ts;
            }
            draw() {
                if (this.collected) return;
                const bobY = Math.sin(this.bobOffset) * 8;
                ctx.save();
                ctx.translate(this.x + this.width/2, this.y + this.height/2 + bobY);
                ctx.rotate(this.rotation);
                ctx.shadowBlur = 30; ctx.shadowColor = '#00ff00';
                ctx.fillStyle = 'rgba(0,255,0,0.3)';
                ctx.beginPath(); ctx.arc(0, 0, 30, 0, Math.PI*2); ctx.fill();
                ctx.fillStyle = '#00ff00';
                ctx.font = '40px Arial'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
                ctx.fillText('🔧', 0, 0);
                ctx.restore();
                ctx.shadowBlur = 0;
            }
            checkCollision(p) {
                if (this.collected) return false;
                return p.x < this.x + this.width && p.x + p.width > this.x &&
                       p.y < this.y + this.height && p.y + p.height > this.y;
            }
        }

        class FlyingPart {
            constructor(x, y, type) {
                this.x = x; this.y = y; this.type = type;
                this.vx = (Math.random() - 0.5) * 15;
                this.vy = -Math.random() * 10 - 5;
                this.rotation = 0; this.vRotation = (Math.random() - 0.5) * 0.3;
                this.scale = 1; this.life = 1; this.gravity = 0.3;
            }
            update(deltaTime) {
                const ts = slowMotionActive ? 0.3 : 1;
                this.x += this.vx * ts; this.y += this.vy * ts;
                this.vy += this.gravity * ts;
                this.rotation += this.vRotation * ts;
                if (this.y > canvas.height + 100) { this.life -= 0.02 * ts; this.scale *= 0.98; }
            }
            draw() {
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.rotate(this.rotation);
                ctx.scale(this.scale, this.scale);
                if (this.type === 'door') {
                    ctx.fillStyle = '#cc0033'; ctx.fillRect(-20,-30,40,60);
                    ctx.strokeStyle = '#666'; ctx.lineWidth=2; ctx.strokeRect(-20,-30,40,60);
                    ctx.fillStyle = '#888'; ctx.fillRect(5,-10,8,3);
                } else if (this.type === 'tire') {
                    ctx.fillStyle = '#111'; ctx.beginPath(); ctx.arc(0,0,15,0,Math.PI*2); ctx.fill();
                } else if (this.type === 'bumper') {
                    ctx.fillStyle = '#444'; ctx.fillRect(-30,-10,60,20);
                } else if (this.type === 'roof') {
                    ctx.fillStyle = '#cc0033'; ctx.beginPath();
                    ctx.moveTo(-30,-20); ctx.lineTo(30,-20); ctx.lineTo(25,20); ctx.lineTo(-25,20); ctx.closePath(); ctx.fill();
                    ctx.strokeStyle = '#666'; ctx.lineWidth=2; ctx.stroke();
                }
                ctx.restore();
            }
        }

        class Particle {
            constructor(x, y, color, spd) {
                this.x = x; this.y = y;
                this.vx = (Math.random() - 0.5) * spd;
                this.vy = (Math.random() - 0.5) * spd;
                this.life = 1; this.color = color; this.size = Math.random()*5+2;
            }
            update(deltaTime) {
                const ts = slowMotionActive ? 0.3 : 1;
                this.x += this.vx * ts; this.y += this.vy * ts;
                this.life -= 0.02 * ts; this.size *= 0.98;
            }
            draw() {
                ctx.save(); ctx.globalAlpha = this.life;
                ctx.fillStyle = this.color;
                ctx.fillRect(this.x, this.y, this.size, this.size);
                ctx.restore();
            }
        }

        class SmokeParticle {
            constructor(x, y) {
                this.x = x + (Math.random()-0.5)*30; this.y = y;
                this.vx = (Math.random()-0.5)*2; this.vy = -Math.random()*3-1;
                this.life = 1; this.size = Math.random()*20+10; this.gray = 50+Math.random()*50;
            }
            update(deltaTime) {
                const ts = slowMotionActive ? 0.3 : 1;
                this.x += this.vx * ts; this.y += this.vy * ts;
                this.size += 0.5*ts; this.life -= 0.015*ts; this.gray += 2*ts;
            }
            draw() {
                ctx.save(); ctx.globalAlpha = this.life*0.6;
                ctx.fillStyle = `rgb(${this.gray},${this.gray},${this.gray})`;
                ctx.beginPath(); ctx.arc(this.x, this.y, this.size, 0, Math.PI*2); ctx.fill();
                ctx.restore();
            }
        }

        // Funções do jogo
        function startGame() {
            document.getElementById('startScreen').classList.add('hidden');
            document.getElementById('hud').classList.remove('hidden');
            document.getElementById('gearPanel').classList.remove('hidden');
            resetGame();
            initAudio();
            gameRunning = true;
            lastTime = Date.now();
            gameLoop();
        }

        function resetGame() {
            player.x = canvas.width/2; player.speedX = 0;
            gameTime = 0; distance = 0; speed = 0; combo = 1; wantedLevel = 1;
            lives = 3; nitroAmount = 100; nitroActive = false;
            shieldActive = false; shieldTime = 0;
            lastHeartSpawn = 0; lastShieldSpawn = 0;
            carDamaged = false; damagedParts = []; flyingParts = []; repairTool = null;
            slowMotionActive = false; slowMotionTime = 0;
            player.missingParts = { door: false, tire: false, bumper: false, roof: false };
            currentGear = 0; rpm = 800; shiftCooldown = 0; updateGearDisplay();
            obstacles = []; particles = []; powerups = [];
            document.getElementById('damageWarning').classList.add('hidden');
            document.getElementById('repairWarning').classList.add('hidden');
            document.getElementById('carStatus').style.display = 'none';
            document.getElementById('slowMotionOverlay').classList.remove('slow-motion-active');
            const existing = document.querySelector('.repair-text');
            if (existing) existing.remove();
            for (let i = 0; i < 10; i++) roadMarkers.push(i * 100);
            updateLivesDisplay();
        }

        function restartGame() { document.getElementById('gameOverScreen').classList.add('hidden'); startGame(); }

        function gameOver(reason) {
            gameRunning = false;
            stopEngineSound();
            document.getElementById('gameOverScreen').classList.remove('hidden');
            document.getElementById('hud').classList.add('hidden');
            document.getElementById('gearPanel').classList.add('hidden');
            document.getElementById('finalTime').textContent = Math.floor(gameTime);
            document.getElementById('finalDistance').textContent = Math.floor(distance);
            document.getElementById('captureReason').textContent = reason;
        }

        function spawnObstacle() {
            // MUITO MENOS carros - ajustado para ser jogável
            if (Math.random() < Math.max(0.008, 0.015 + wantedLevel*0.005)) obstacles.push(new Obstacle());
        }

        function spawnPowerUps(deltaTime) {
            lastHeartSpawn += deltaTime;
            if (lastHeartSpawn >= heartSpawnInterval && lives < maxLives) {
                lastHeartSpawn = 0; powerups.push(new PowerUp('heart'));
            }
            lastShieldSpawn += deltaTime;
            if (lastShieldSpawn >= shieldSpawnInterval && !shieldActive) {
                lastShieldSpawn = 0; powerups.push(new PowerUp('shield'));
            }
            if (Math.random() < 0.002) powerups.push(new PowerUp('nitro'));
            if (carDamaged && !repairTool && Math.random() < 0.005) repairTool = new RepairTool();
        }

        function showPowerupIndicator(txt, cor) {
            const div = document.createElement('div');
            div.className = 'powerup-indicator'; div.style.color = cor; div.textContent = txt;
            document.body.appendChild(div);
            setTimeout(() => div.remove(), 1000);
        }

        function showRepairText() {
            const old = document.querySelector('.repair-text'); if (old) old.remove();
            const div = document.createElement('div');
            div.className = 'repair-text'; div.textContent = 'CARRO REPARADO!';
            document.body.appendChild(div);
            setTimeout(() => div.remove(), 5000);
        }

        function activateNitro() {
            if (nitroAmount > 0 && !nitroActive) {
                nitroActive = true;
                showPowerupIndicator('NITRO!', '#ff6600');
                for (let i = 0; i < 10; i++) particles.push(new Particle(player.x+player.width/2+(Math.random()-0.5)*30, player.y+player.height, '#ff6600', 5));
            }
        }

        function activateShield() {
            shieldActive = true; shieldTime = maxShieldTime;
            showPowerupIndicator('ESCUDO ATIVADO!', '#00ffff');
            document.getElementById('shieldContainer').classList.add('shield-active');
            document.getElementById('shieldContainer').style.opacity = '1';
            document.getElementById('shieldTimer').classList.remove('hidden');
        }

        function addLife() {
            if (lives < maxLives) { lives++; showPowerupIndicator('+1 VIDA!', '#ff0040'); updateLivesDisplay(); }
        }

        function updateLivesDisplay() {
            const container = document.getElementById('livesDisplay');
            container.innerHTML = '';
            for (let i = 0; i < maxLives; i++) {
                const h = document.createElement('span');
                h.className = 'life-heart';
                if (i >= lives) h.classList.add('lost');
                h.textContent = '❤️';
                container.appendChild(h);
            }
        }

        function activateSlowMotion() {
            slowMotionActive = true; slowMotionTime = maxSlowMotionTime;
            document.getElementById('slowMotionOverlay').classList.add('slow-motion-active');
        }
        function deactivateSlowMotion() { slowMotionActive = false; document.getElementById('slowMotionOverlay').classList.remove('slow-motion-active'); }

        function damageCar() {
            if (shieldActive || player.invulnerable) return;
            activateSlowMotion();
            lives--; updateLivesDisplay();
            const parts = ['door','tire','bumper','roof'];
            const num = Math.random() > 0.5 ? 2 : 1;
            for (let i = 0; i < num; i++) {
                const tipo = parts[Math.floor(Math.random()*parts.length)];
                if (!player.missingParts[tipo]) {
                    player.missingParts[tipo] = true;
                    flyingParts.push(new FlyingPart(player.x+player.width/2, player.y+player.height/2, tipo));
                    if (tipo === 'roof') showPowerupIndicator('TETO VOOU! 🏎️👨‍🚀', '#ff6600');
                }
            }
            for (let i = 0; i < 30; i++) particles.push(new Particle(player.x+player.width/2, player.y+player.height/2, '#ff0000', 8));
            if (lives === 1) for (let i=0;i<20;i++) particles.push(new SmokeParticle(player.x+player.width/2, player.y+20));
            carDamaged = true;
            document.getElementById('carStatus').style.display = 'block';
            document.getElementById('damageWarning').classList.remove('hidden');
            document.getElementById('repairWarning').classList.remove('hidden');
            player.invulnerable = true; player.invulnerableTime = 3;
            if (lives <= 0) gameOver('Você perdeu todas as vidas!');
        }

        function repairCar() {
            activateSlowMotion();
            carDamaged = false;
            player.missingParts = { door:false, tire:false, bumper:false, roof:false };
            repairTool = null;
            document.getElementById('carStatus').style.display = 'none';
            document.getElementById('damageWarning').classList.add('hidden');
            document.getElementById('repairWarning').classList.add('hidden');
            showRepairText();
            for (let i=0;i<20;i++) particles.push(new Particle(player.x+player.width/2, player.y+player.height/2, '#00ff00', 6));
        }

        function updatePlayer(deltaTime) {
            const ts = slowMotionActive ? 0.3 : 1;
            if (shiftCooldown > 0) shiftCooldown -= deltaTime;
            const spdMult = carDamaged ? 0.6 : 1;
            const gearMult = getGearMultiplier();
            if (keys.left) player.speedX -= 0.5 * spdMult;
            if (keys.right) player.speedX += 0.5 * spdMult;
            player.speedX *= player.friction;
            player.x += player.speedX * ts;
            player.x = Math.max(50, Math.min(canvas.width - 50 - player.width, player.x));
            if (player.x <= 50 || player.x >= canvas.width - 50 - player.width) player.speedX = 0;

            let curMaxSpeed = maxSpeed * (carDamaged ? 0.7 : 1);
            if (keys.space && nitroAmount > 0 && !nitroActive) activateNitro();
            if (nitroActive) {
                if (keys.space && nitroAmount > 0) {
                    curMaxSpeed += nitroBoost;
                    nitroAmount -= 30 * deltaTime;
                    if (Math.random() < 0.5) particles.push(new Particle(player.x+player.width/2+(Math.random()-0.5)*20, player.y+player.height, '#ff6600', 4));
                } else nitroActive = false;
            } else if (nitroAmount < maxNitro) nitroAmount += 5 * deltaTime;

            const baseAccel = acceleration * gearMult * spdMult;
            if (keys.up && Math.abs(speed) < curMaxSpeed && currentGear !== 0) speed += baseAccel * ts;
            if (keys.down && speed > -30) speed -= acceleration * 2 * ts;
            if (!keys.up && !keys.down) {
                if (speed > 0) speed -= 0.5 * ts;
                if (speed < 0) speed += 0.5 * ts;
                if (Math.abs(speed) < 1) speed = 0;
            }
            if (currentGear > 0) {
                const info = gearRatios[currentGear];
                if (speed > info.maxSpeed) speed = info.maxSpeed;
                if (speed < info.minSpeed && speed > 0) speed = info.minSpeed;
            } else if (currentGear === -1) {
                if (speed < -50) speed = -50;
                if (speed > 0) speed = 0;
            } else {
                if (speed > 0) speed -= 2 * ts;
                if (speed < 0) speed += 2 * ts;
            }
            if (!nitroActive && Math.random()<0.3) particles.push(new Particle(player.x+player.width/2+(Math.random()-0.5)*20, player.y+player.height, Math.abs(speed)>200?'#ff6600':'#666', 3));
            if (lives===1 && Math.random()<0.3) particles.push(new SmokeParticle(player.x+player.width/2, player.y+20));
            if (player.invulnerable) {
                player.invulnerableTime -= deltaTime;
                if (player.invulnerableTime <= 0) player.invulnerable = false;
            }
            updateRPM();
        }

        function drawAlisonWithHelmet(x, y) {
            const cx = x + 30, hy = y + 35;
            ctx.fillStyle = '#333';
            ctx.fillRect(x+15, y+45, 30, 25);
            ctx.fillStyle = '#ffdbac';
            ctx.fillRect(cx-5, hy+15, 10, 10);
            ctx.fillStyle = '#ffdbac';
            ctx.beginPath(); ctx.arc(cx, hy, 12, 0, Math.PI*2); ctx.fill();
            ctx.fillStyle = '#ff0040';
            ctx.beginPath(); ctx.arc(cx, hy, 14, Math.PI, 0); ctx.fill();
            ctx.fillStyle = '#111';
            ctx.beginPath(); ctx.arc(cx, hy+2, 12, Math.PI*0.8, Math.PI*0.2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.beginPath(); ctx.arc(cx-4, hy-2, 4, 0, Math.PI*2); ctx.fill();
            ctx.strokeStyle = '#ffff00'; ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(cx, hy, 14, Math.PI, 0); ctx.stroke();
            ctx.fillStyle = '#ffdbac'; ctx.strokeStyle = '#444'; ctx.lineWidth = 3;
            ctx.beginPath(); ctx.arc(cx, y+55, 15, 0, Math.PI, true); ctx.stroke();
            ctx.fillStyle = '#333';
            ctx.beginPath(); ctx.arc(cx-12, y+55, 6, 0, Math.PI*2); ctx.fill();
            ctx.beginPath(); ctx.arc(cx+12, y+55, 6, 0, Math.PI*2); ctx.fill();
            if (Math.abs(speed) > 200 && player.missingParts.roof) {
                ctx.strokeStyle = '#8B4513'; ctx.lineWidth = 3;
                for (let i=0;i<3;i++) {
                    ctx.beginPath();
                    ctx.moveTo(cx-10+i*5, hy);
                    ctx.quadraticCurveTo(cx-15+i*5, hy-15-(Math.abs(speed)-200)/10, cx-20+i*5, hy-5);
                    ctx.stroke();
                }
            }
        }

        function drawPlayer() {
            const tilt = player.speedX * 2;
            if (player.invulnerable && Math.floor(Date.now()/100)%2===0) ctx.globalAlpha = 0.5;
            ctx.save();
            ctx.translate(player.x+player.width/2, player.y+player.height/2);
            ctx.rotate(tilt * Math.PI/180);
            ctx.translate(-(player.x+player.width/2), -(player.y+player.height/2));

            if (shieldActive) {
                ctx.strokeStyle = `rgba(0,255,255,${0.5+Math.sin(Date.now()*0.01)*0.3})`;
                ctx.lineWidth = 4;
                ctx.beginPath();
                ctx.arc(player.x+player.width/2, player.y+player.height/2, 70, 0, Math.PI*2);
                ctx.stroke();
            }

            ctx.fillStyle = 'rgba(0,0,0,0.5)';
            ctx.fillRect(player.x+10, player.y+10, player.width, player.height);
            const gradient = ctx.createLinearGradient(player.x, player.y, player.x+player.width, player.y);
            if (nitroActive) { gradient.addColorStop(0,'#ff6600'); gradient.addColorStop(0.5,'#ffaa00'); gradient.addColorStop(1,'#ff6600'); }
            else { gradient.addColorStop(0,'#cc0033'); gradient.addColorStop(0.5,'#ff0040'); gradient.addColorStop(1,'#cc0033'); }
            ctx.fillStyle = gradient;
            ctx.fillRect(player.x, player.y, player.width, player.height);

            if (!player.missingParts.roof) {
                ctx.fillStyle = nitroActive ? '#ff8800' : '#cc0033';
                ctx.beginPath();
                ctx.moveTo(player.x+5, player.y+25);
                ctx.lineTo(player.x+player.width-5, player.y+25);
                ctx.lineTo(player.x+player.width-8, player.y+5);
                ctx.lineTo(player.x+8, player.y+5);
                ctx.closePath(); ctx.fill();
            } else {
                drawAlisonWithHelmet(player.x, player.y);
                ctx.strokeStyle = '#666'; ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(player.x+8, player.y+5);
                ctx.lineTo(player.x+player.width-8, player.y+5);
                ctx.stroke();
            }

            ctx.fillStyle = 'rgba(0,0,0,0.8)';
            ctx.fillRect(player.x+8, player.y+28, 18, 18);
            ctx.fillRect(player.x+34, player.y+28, 18, 18);

            if (!player.missingParts.tire) {
                ctx.fillStyle = '#111';
                ctx.fillRect(player.x-5, player.y+15, 10, 25);
                ctx.fillRect(player.x+player.width-5, player.y+15, 10, 25);
                ctx.fillRect(player.x-5, player.y+60, 10, 25);
                ctx.fillRect(player.x+player.width-5, player.y+60, 10, 25);
            }
            if (!player.missingParts.bumper) {
                ctx.fillStyle = '#888';
                ctx.fillRect(player.x-3, player.y+5, player.width+6, 8);
                ctx.fillStyle = '#666';
                ctx.fillRect(player.x-3, player.y+87, player.width+6, 8);
            }
            if (!player.missingParts.door) {
                ctx.strokeStyle = '#666'; ctx.lineWidth = 2;
                ctx.strokeRect(player.x+6, player.y+30, 48, 55);
                ctx.fillStyle = '#888';
                ctx.fillRect(player.x+40, player.y+55, 8, 3);
            }

            ctx.restore();
            ctx.globalAlpha = 1;
        }

        function drawRoad() {
            ctx.fillStyle = '#1a1a1a';
            ctx.fillRect(50, 0, canvas.width-100, canvas.height);
            ctx.strokeStyle = '#ffff00'; ctx.lineWidth = 3; ctx.setLineDash([30,20]);
            ctx.beginPath();
            ctx.moveTo(canvas.width/2, -20); ctx.lineTo(canvas.width/2, canvas.height+20);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
            ctx.beginPath();
            ctx.moveTo(65,0); ctx.lineTo(65,canvas.height);
            ctx.moveTo(canvas.width-65,0); ctx.lineTo(canvas.width-65,canvas.height);
            ctx.stroke();
            ctx.fillStyle = '#ffff00';
            for (let i=0;i<roadMarkers.length;i++) {
                const y = (roadMarkers[i] + (distance*0.5)) % canvas.height;
                ctx.fillRect(60,y,15,4);
                ctx.fillRect(canvas.width-75,y,15,4);
            }
        }

        function drawHUD() {
            document.getElementById('distanceDisplay').textContent = Math.floor(distance)+'m';
            document.getElementById('timeDisplay').textContent = Math.floor(gameTime)+'s';
            document.getElementById('speedText').textContent = Math.floor(Math.abs(speed))+' km/h';
            document.getElementById('speedBar').style.width = (Math.abs(speed)/maxSpeed*100)+'%';
            document.getElementById('nitroBar').style.width = nitroAmount+'%';
            document.getElementById('comboDisplay').textContent = 'x'+combo;
            const stars = document.getElementById('wantedStars');
            stars.innerHTML = '';
            for (let i=0;i<wantedLevel;i++) {
                const s = document.createElement('span'); s.className='star'; s.textContent='★'; stars.appendChild(s);
            }
            if (shieldActive) document.getElementById('shieldTimer').textContent = Math.floor(shieldTime)+'s';
            else {
                document.getElementById('shieldTimer').classList.add('hidden');
                document.getElementById('shieldContainer').classList.remove('shield-active');
                document.getElementById('shieldContainer').style.opacity = '0.3';
            }
        }

        function checkCollisions() {
            for (let i = obstacles.length-1; i>=0; i--) {
                const obs = obstacles[i];
                if (player.x < obs.x+obs.width && player.x+player.width > obs.x &&
                    player.y < obs.y+obs.height && player.y+player.height > obs.y) {
                    if (!player.invulnerable) damageCar();
                    obstacles.splice(i,1); combo=1; continue;
                }
                if (obs.y > canvas.height+100) { obstacles.splice(i,1); distance+=10; }
            }
            for (let i = powerups.length-1; i>=0; i--) {
                const pu = powerups[i];
                if (player.x < pu.x+pu.width && player.x+player.width > pu.x &&
                    player.y < pu.y+pu.height && player.y+player.height > pu.y) {
                    if (pu.type==='heart') addLife();
                    else if (pu.type==='shield') activateShield();
                    else if (pu.type==='nitro') { nitroAmount = Math.min(maxNitro, nitroAmount+50); showPowerupIndicator('NITRO RECARREGADO!','#ff6600'); }
                    powerups.splice(i,1); combo = Math.min(10, combo+0.5);
                }
            }
            if (repairTool && !repairTool.collected && repairTool.checkCollision(player)) {
                repairTool.collected = true; repairCar();
            }
        }

        function update(deltaTime) {
            if (!gameRunning) return;
            if (slowMotionActive) { slowMotionTime -= deltaTime; if (slowMotionTime<=0) deactivateSlowMotion(); }
            if (shieldActive) { shieldTime -= deltaTime; if (shieldTime<=0) { shieldActive=false; document.getElementById('shieldContainer').classList.remove('shield-active'); document.getElementById('shieldContainer').style.opacity='0.3'; document.getElementById('shieldTimer').classList.add('hidden'); } }
            if (keys.q && shiftCooldown<=0) { shiftUp(); keys.q=false; }
            if (keys.e && shiftCooldown<=0) { shiftDown(); keys.e=false; }
            updatePlayer(deltaTime);
            spawnObstacle();
            spawnPowerUps(deltaTime);
            for (let obs of obstacles) obs.update(deltaTime);
            for (let pu of powerups) pu.update(deltaTime);
            if (repairTool && !repairTool.collected) { repairTool.update(deltaTime); if (repairTool.y > canvas.height+100) repairTool=null; }
            for (let i=particles.length-1;i>=0;i--) { particles[i].update(deltaTime); if (particles[i].life<=0) particles.splice(i,1); }
            for (let i=flyingParts.length-1;i>=0;i--) { flyingParts[i].update(deltaTime); if (flyingParts[i].life<=0||flyingParts[i].scale<0.1) flyingParts.splice(i,1); }
            updateEngineSound();
            checkCollisions();
            distance += (Math.abs(speed)/60)*deltaTime;
            gameTime += deltaTime;
            wantedLevel = Math.min(5, 1 + Math.floor(gameTime/30));
        }

        function draw() {
            ctx.clearRect(0,0,canvas.width,canvas.height);
            const bg = ctx.createLinearGradient(0,0,0,canvas.height);
            bg.addColorStop(0,'#0a0a2e'); bg.addColorStop(0.5,'#0a0a1a'); bg.addColorStop(1,'#0a0a0a');
            ctx.fillStyle = bg; ctx.fillRect(0,0,canvas.width,canvas.height);
            drawRoad();
            drawPlayer();
            for (let obs of obstacles) obs.draw();
            for (let pu of powerups) pu.draw();
            if (repairTool && !repairTool.collected) repairTool.draw();
            for (let p of particles) p.draw();
            for (let fp of flyingParts) fp.draw();
            if (slowMotionActive) { ctx.fillStyle='rgba(0,0,255,0.1)'; ctx.fillRect(0,0,canvas.width,canvas.height); }
            if (lives===1 && carDamaged) { ctx.fillStyle='rgba(255,0,0,0.05)'; ctx.fillRect(0,0,canvas.width,canvas.height); }
            drawHUD();
        }

        function gameLoop() {
            if (!gameRunning) return;
            const now = Date.now();
            const deltaTime = Math.min(0.1, (now - lastTime)/1000);
            lastTime = now;
            update(deltaTime);
            draw();
            requestAnimationFrame(gameLoop);
        }

        updateGearDisplay();