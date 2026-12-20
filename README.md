# ₿ Times Gate · Bitcoin

ราคา Bitcoin บน **Divoom Times Gate** จอละหลัก ตัวเลขใหญ่เต็มจอ มองจากอีกฝั่งห้องก็อ่านออก
ส่วนบนและล่างของแต่ละจอแสดงข้อมูลที่ bitcoiner อยากดู: block, fee, hashrate, difficulty, node, halving

![screens](docs/screens.png)

| เอฟเฟกต์ | |
|---|---|
| ตัวเลขเปลี่ยน: หมุนแบบ odometer แฟลชเขียว (ขึ้น) / แดง (ลง) | ![roll](docs/fx-roll-up.gif) |
| เจอ block ใหม่: แฟลช + วงคลื่น + "NEW BLOCK!" | ![block](docs/fx-new-block.gif) |

## แต่ละจอแสดงอะไร

| จอ | ตัวเลขใหญ่ | หัวจอ | ท้ายจอ (สลับ 3 หน้า) | แถบล่าง |
|---|---|---|---|---|
| 1 | หลักหมื่น (มี `$`) | ● LIVE · BTC/USD | 24H ▲▼ % · sats/$ (Moscow time) · High/Low 24h | ราคาตอนนี้อยู่ตรงไหนในช่วง 24h |
| 2 | หลักพัน (มี `,`) | BLOCK + ความสูง | กี่นาทีที่แล้ว · pool ที่ขุด · จำนวน tx | เวลาจาก block ล่าสุด เทียบ 10 นาที |
| 3 | หลักร้อย | FEE sat/vB (สีตามระดับ fee) | High/Med/Low fee · tx ใน mempool · vMB ≈ กี่ block | block ใน mempool ที่รอขุด |
| 4 | หลักสิบ | HASH EH/s | difficulty adjustment ▲▼ % · อีกกี่ block · epoch % | ความคืบหน้า epoch |
| 5 | หลักหน่วย | NODES (bitnodes) | halving อีกกี่วัน · Lightning nodes · block subsidy | ความคืบหน้าสู่ halving |

ถ้าราคาเกิน $100,000 สองหลักแรกจะอยู่รวมกันในจอแรก (เช่น `10` `4` `6` `2` `4`)

ทุกจอมีแอนิเมชันวนตลอด: ประกายแสงวิ่งผ่านตัวเลขไล่จากซ้ายไปขวา, glow หายใจ, ไอคอนขยับ, ข้อมูลท้ายจอเลื่อนสลับหน้า

ข้อมูลมาจาก [mempool.space](https://mempool.space), Coinbase (สำรองด้วย Kraken), [bitnodes.io](https://bitnodes.io)
และถ้ามีโหนดของตัวเอง (Umbrel / Start9) ก็ตั้ง `MEMPOOL_API` ให้ดึงจากโหนดตัวเองได้ เพราะ *don't trust, verify*

---

## ทำงานยังไง (อ่านก่อน deploy)

Times Gate รับคำสั่งผ่าน **HTTP API ในวง LAN เท่านั้น** (`http://<ip>/post`) จาก internet สั่งตรงไม่ได้
จึงต้องมีเครื่องหนึ่งที่อยู่ Wi-Fi เดียวกับ Divoom คอยส่งภาพให้

```
mempool.space / Coinbase / bitnodes
            │
            ▼
   ┌──────────────────┐   Draw/SendHttpGif (JPEG ทีละเฟรม)   ┌──────────────┐
   │  btc-times-gate  │ ───────────────────────────────────▶ │  Times Gate  │
   │  (PC / Pi / NAS) │                                      │   5 จอ        │
   └──────────────────┘                                      └──────────────┘
            │
            └──▶ หน้าเว็บ preview  http://<เครื่องนี้>:8080
```

- **ทำให้ Divoom แสดงราคา** → รันบนเครื่องในบ้าน (PC ที่เปิดทิ้งไว้, Raspberry Pi, NAS) ดู [วิธีที่ 1](#วิธีที่-1-รันในบ้าน-ให้-divoom-แสดงผล-แนะนำ)
- **เปิดหน้าเว็บให้คนอื่นดูได้ (public)** → deploy ขึ้น cloud ดู [วิธีที่ 2](#วิธีที่-2-deploy-เป็น-public-web)
- ทำทั้งสองอย่างพร้อมกันได้: cloud ไว้โชว์หน้าเว็บ เครื่องในบ้านไว้ส่งเข้า Divoom

---

## เริ่มต้นเร็ว (Windows)

ต้องมี [Node.js 20+](https://nodejs.org)

```powershell
git clone https://github.com/saranpol/divoom.git
```

```powershell
cd divoom; npm install
```

ดูหน้าตาบนเว็บก่อน (ยังไม่ต้องมี Divoom):

```powershell
npm start
```

แล้วเปิด http://localhost:8080 กดปุ่ม ▲ ▼ ⛏ ใต้จอเพื่อดูเอฟเฟกต์

### ต่อกับ Times Gate

1. **หา IP ของ Divoom:** แอป Divoom → อุปกรณ์ → Settings → Device info (หรือดูใน router) แนะนำให้ล็อก IP ไว้ใน router (DHCP reservation)
2. **หา LocalToken:** แอป Divoom → Settings ของอุปกรณ์ จะมีตัวเลข LocalToken (firmware บางรุ่นไม่ต้องใช้)
3. สร้างไฟล์ `.env`:

```powershell
Copy-Item .env.example .env; notepad .env
```

ใส่อย่างน้อย `DIVOOM_IP=` และ `DIVOOM_TOKEN=`

4. **ทดสอบการเชื่อมต่อ + ลำดับจอ:**

```powershell
npm run probe
```

แต่ละจอจะขึ้นเลข 0-4 ถ้าเรียงจากซ้ายไปขวาไม่ใช่ `0 1 2 3 4` ให้ใส่ตามที่เห็นใน `SCREEN_ORDER` เช่น `SCREEN_ORDER=4,3,2,1,0`

5. **รันจริง:**

```powershell
npm start
```

จะส่งภาพเข้า Divoom ทุก 15 วินาที (เฉพาะจอที่เปลี่ยน) และเปิดหน้าเว็บที่ :8080 ไปด้วย
ถ้าไม่ต้องการหน้าเว็บ ใช้ `npm run push` แทน

> **Times Gate รุ่น HW 402** ใช้ `DIVOOM_PORT=9000` และ `DIVOOM_PATH=/divoom_api`

---

## วิธีที่ 1: รันในบ้าน ให้ Divoom แสดงผล (แนะนำ)

เลือกอย่างใดอย่างหนึ่ง

### A. Docker (Raspberry Pi / NAS / Linux / Windows)

image รองรับ x64, arm64 (Pi 4/5) และ armv7

```bash
docker build -t btc-times-gate .
docker run -d --name btc-gate --restart unless-stopped \
  --env-file .env -p 8080:8080 btc-times-gate
```

ดู log: `docker logs -f btc-gate` จะเห็นบรรทัดแบบ `[gate] $46262 #980991 fee 1 -> screens 3,4`

### B. Windows PC ที่เปิดทิ้งไว้ (pm2)

```powershell
npm install -g pm2 pm2-windows-startup
```

```powershell
pm2 start src/server.js --name btc-gate; pm2 save; pm2-startup install
```

### C. Raspberry Pi แบบไม่ใช้ Docker (systemd)

```bash
sudo tee /etc/systemd/system/btc-gate.service >/dev/null <<EOF
[Unit]
Description=BTC Times Gate
After=network-online.target
[Service]
WorkingDirectory=$PWD
ExecStart=$(which node) src/server.js
Restart=always
User=$USER
[Install]
WantedBy=multi-user.target
EOF
sudo systemctl enable --now btc-gate
```

---

## วิธีที่ 2: Deploy เป็น public web

ขึ้น cloud ได้หน้าเว็บ preview แบบ live ที่ใครก็เปิดดูได้ พร้อม GIF ของแต่ละจอที่ `/gif/0.gif` ถึง `/gif/4.gif`
(cloud ส่งเข้า Divoom ในบ้านโดยตรงไม่ได้ ดูหัวข้อถัดไป)

### Render (ฟรี, คลิกเดียว)

1. push repo นี้ขึ้น GitHub
2. ไปที่ https://render.com/deploy?repo=https://github.com/saranpol/divoom
3. Render อ่าน `render.yaml` แล้ว build จาก `Dockerfile` ให้เอง ได้ URL แบบ `https://btc-times-gate.onrender.com`

(แพ็กเกจฟรีจะหลับเมื่อไม่มีคนเข้า เปิดครั้งแรกรอราว 30-60 วินาที)

### Google Cloud Run

```bash
gcloud run deploy btc-times-gate --source . --region asia-southeast1 \
  --allow-unauthenticated --port 8080 --min-instances 0
```

### Fly.io

```bash
fly launch --no-deploy --internal-port 8080 && fly deploy
```

### ให้ Divoom แสดงผลเมื่อ deploy บน cloud แล้ว

Divoom รับคำสั่งจาก LAN เท่านั้น จึงยังต้องมีเครื่องในบ้านหนึ่งเครื่อง เลือกได้ 2 แบบ

1. **(แนะนำ) รัน pusher ในบ้าน** ตามวิธีที่ 1 โดยใช้ `npm run push` ก็พอ เครื่องในบ้านจะ render และส่งภาพเอง
   หน้าเว็บบน cloud กับ Divoom จะแสดงเหมือนกันเพราะใช้โค้ดเดียวกัน
2. **URL mode:** เครื่องในบ้านแค่สั่ง `Device/PlayGif` ให้ Divoom ไปโหลด GIF จาก server เอง เครื่องในบ้านแทบไม่ต้องทำงาน

   ```env
   DIVOOM_MODE=url
   PUBLIC_URL=http://<server ที่ Divoom เข้าถึงได้>:8080
   ```

   หมายเหตุ: firmware ของ Divoom อาจโหลดจาก `https://` ไม่ได้ และ GIF แต่ละไฟล์ใหญ่ราว 250 KB
   ถ้าใช้ไม่ได้ให้ชี้ `PUBLIC_URL` ไปที่เครื่องในบ้านเป็น `http://` หรือกลับไปใช้ `frames` mode

> ไม่แนะนำให้ port-forward Divoom ออก internet เพราะ API ของมันไม่มีการป้องกันที่ดีพอ

---

## ตั้งค่า (`.env`)

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `DIVOOM_IP` | | IP ของ Times Gate (ไม่ใส่ = โหมดเว็บอย่างเดียว) |
| `DIVOOM_TOKEN` | | LocalToken จากแอป Divoom |
| `DIVOOM_PORT` / `DIVOOM_PATH` | `80` / `/post` | HW 402: `9000` / `/divoom_api` |
| `SCREEN_ORDER` | `0,1,2,3,4` | LCD index ของแต่ละจอจากซ้ายไปขวา |
| `DIVOOM_BRIGHTNESS` | | 0-100 |
| `DIVOOM_MODE` | `frames` | `frames` หรือ `url` |
| `PUSH_INTERVAL` | `15` | ตรวจข้อมูลใหม่ทุกกี่วินาที |
| `INFO_REFRESH` | `60` | ถ้าตัวเลขใหญ่ไม่เปลี่ยน (เปลี่ยนแค่ตัวหนังสือเล็ก) จะส่งซ้ำห่างกันอย่างน้อยกี่วินาที |
| `FRAMES` / `FRAME_MS` | `40` / `150` | จำนวนเฟรมต่อลูป (สูงสุด 59) และความเร็ว |
| `TRANSITIONS` | `on` | เอฟเฟกต์หมุนตัวเลข + block ใหม่ |
| `PORT` | `8080` | พอร์ตหน้าเว็บ |
| `PUBLIC_URL` | | ใช้กับ URL mode |
| `MEMPOOL_API` | `https://mempool.space/api` | ชี้ไป mempool ของโหนดตัวเองได้ เช่น `http://umbrel.local:3006/api` |

## คำสั่งที่มี

| คำสั่ง | ทำอะไร |
|---|---|
| `npm start` | หน้าเว็บ + ส่งเข้า Divoom (ถ้าตั้ง `DIVOOM_IP`) |
| `npm run push` | ส่งเข้า Divoom อย่างเดียว (`-- --once` = ส่งครั้งเดียวแล้วจบ) |
| `npm run probe` | ทดสอบการเชื่อมต่อ + แสดงเลข LCD บนแต่ละจอ |
| `npm run render` | เรนเดอร์ทุกจอเป็น GIF/PNG ลง `out/` (`-- --price 104624` ลองราคาสมมติ) |
| `npm run fake-gate` | Times Gate จำลองไว้ทดสอบโดยไม่มีเครื่องจริง |

## แก้ปัญหา

- **จอค้างที่ "loading"**: PicID ต้องเพิ่มขึ้นเรื่อยๆ โปรแกรม reset ให้ตอนเริ่มและเมื่อเกิด error อยู่แล้ว ลองรีสตาร์ทโปรแกรม
- **`DeviceToken is err`**: ใส่ `DIVOOM_TOKEN` ให้ถูก (ตัวเลขล้วน)
- **ส่งแล้วจอไม่เปลี่ยน / ช้า / Divoom รีบูต**: ลดภาระด้วย `FRAMES=24`, `PUSH_INTERVAL=30` หรือ `TRANSITIONS=off`
- **จอสลับตำแหน่ง**: รัน `npm run probe` แล้วตั้ง `SCREEN_ORDER`

## โครงสร้างโค้ด

```
src/data.js            ดึงข้อมูล (ราคา, mempool, difficulty, hashrate, nodes) แต่ละแหล่งมีรอบ refresh ของตัวเอง
src/render/screens.js  แปลงข้อมูลเป็น "spec" ของแต่ละจอ (ข้อความ, สี, แถบ)
src/render/draw.js     วาดเฟรม 128×128 ด้วย canvas
src/render/animate.js  สร้างลูปแอนิเมชัน, roll, new block และเข้ารหัส JPEG/GIF
src/divoom.js          client สำหรับ Times Gate local API
src/pusher.js          ส่งเฉพาะจอที่เปลี่ยน + เอฟเฟกต์
src/server.js          หน้าเว็บ preview + /api/state + /gif/*
```

ฟอนต์: [Anton](https://github.com/googlefonts/AntonFont) และ [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL Open Font License)
