# ₿ Times Gate · Bitcoin

ราคา Bitcoin บน **Divoom Times Gate** จอละหลัก ตัวเลขใหญ่เต็มจอ มองจากอีกฝั่งห้องก็อ่านออก
มี **CDC ActionZone** (ของ อ.ตั๊ม / ลุงโฉลก Chaloke.com) บอกว่าตอนนี้ **เขียวหรือแดง**
และทุกๆ สองสามนาทีจะสลับเป็น **กราฟแท่งเทียนยาวเต็ม 5 จอ** แล้วกลับมาที่ราคา

ฟรี โอเพนซอร์ส ไม่มีบัญชี ไม่มีค่าบริการ ไม่ต้องพึ่ง server ของใคร รันบนเครื่องในบ้านคุณเองทั้งหมด

![screens](docs/screens.png)

---

## ติดตั้ง (คนทั่วไป ไม่ต้องเขียนโค้ด)

> 📖 **คู่มือติดตั้งละเอียดทีละขั้น (มีวิธีเอา LocalToken จากแอป Divoom, Raspberry Pi, Synology, แก้ปัญหา):** [docs/INSTALL.md](docs/INSTALL.md) · [English](docs/INSTALL.md#install-guide-english)

### Windows: ติดตั้งแบบโปรแกรมทั่วไป

1. ไปที่ [**Releases**](https://github.com/saranpol/divoom/releases/latest) แล้วโหลด **`BTC-Times-Gate-Setup-….exe`**
2. ดับเบิลคลิก → **Next → Install → Finish** (ถ้าขึ้น "Windows protected your PC" ให้กด More info → Run anyway)
3. เบราว์เซอร์จะเปิดหน้า **Setup** เอง จากนั้น
   - กด **🔍 ค้นหาอัตโนมัติ** ระบบจะเจอ Times Gate ในบ้าน
   - ใส่ **LocalToken** (แอป Divoom → เลือก Times Gate → Settings → Device Information)
   - กด **ทดสอบ** แต่ละจอจะขึ้นเลข 0-4 ถ้าลำดับไม่ตรงให้เลือกใหม่
   - กด **💾 บันทึก** ราคาจะขึ้นจอทันที

โปรแกรมรันเงียบๆ เบื้องหลังและเปิดเองทุกครั้งที่เปิดคอม มีไอคอนบน Desktop และใน Start Menu ถอนได้จาก Settings → Apps
(ไม่อยากติดตั้ง ใช้ไฟล์ `…-windows-x64.zip` แบบ portable แทนได้)

### Raspberry Pi / NAS / Linux / Mac: Docker คำสั่งเดียว

```bash
docker run -d --name btc-gate --restart unless-stopped \
  -p 8080:8080 -v btc-gate:/data ghcr.io/saranpol/divoom:latest
```

แล้วเปิด `http://<IP ของเครื่องนั้น>:8080/setup` ตั้งค่าเหมือนข้างบน
(รองรับ x64, Raspberry Pi 3/4/5 แบบ arm64 และ armv7)

### นักพัฒนา

```powershell
git clone https://github.com/saranpol/divoom.git
```

```powershell
cd divoom; npm install; npm start
```

แล้วเปิด http://localhost:8080/setup

---

## แต่ละจอแสดงอะไร

| จอ | ตัวเลขใหญ่ | หัวจอ | ท้ายจอ (สลับ 3 หน้า) | แถบล่าง |
|---|---|---|---|---|
| 1 | หลักแรก + `$` | **CDC 1D** เขียว/แดง/… | 24h ▲▼ % · **CDC 1W** · sats/$ | ราคาอยู่ตรงไหนในช่วง 24h |
| 2 | หลักที่ 2 | BLOCK + ความสูง | กี่นาทีที่แล้ว · pool ที่ขุด · จำนวน tx | เวลาจาก block ล่าสุด เทียบ 10 นาที |
| 3 | หลักที่ 3 | FEE sat/vB (สีตามระดับ fee) | High/Med/Low · tx ใน mempool · vMB | block ใน mempool ที่รอขุด |
| 4 | หลักที่ 4 | HASH EH/s | difficulty adjustment · อีกกี่ block · epoch % | ความคืบหน้า epoch |
| 5 | หลักที่ 5 + k/M | NODES (bitnodes) | halving อีกกี่วัน · Lightning nodes · subsidy | ความคืบหน้าสู่ halving |

**แถบสีบนสุดของทั้ง 5 จอ** คือสี CDC ActionZone รายวัน มองไกลๆ ก็รู้ทันทีว่าตอนนี้เขียวหรือแดง

### ราคาเกินแสน เกินล้าน

แสดงเป็นตัวเลข 5 หลักเสมอ (ตัดเศษทิ้ง ไม่ปัดขึ้น) ทศนิยมกับหน่วย `k` `M` `B` เป็นตัวเล็กๆ ที่มุมจอ

| ราคา | บนจอ |
|---|---|
| $46,262 | `4` `6,` `2` `6` `2` |
| $123,456 | `1` `2` `3.` `4` `5k` |
| $1,234,567 | `1.` `2` `3` `4` `5M` |
| $12,345,678 | `1` `2.` `3` `4` `5M` |

![formats](docs/formats.png)

### CDC ActionZone + กราฟ 5 จอ

ทุก `CHART_EVERY` วินาที (ค่าเริ่มต้น 15 นาที) ทั้ง 5 จอจะสลับเป็นกราฟรายวันย้อนหลัง 90 วัน นาน 20 วิ แล้วกลับมาที่ราคา

- แท่งเทียนระบายสีตามโซน CDC แบบเดียวกับบน TradingView
- เส้น EMA 12 (แดง) และ EMA 26 (น้ำเงิน) พร้อมแถบสีระหว่างเส้น
- ▲ จุดซื้อ (แท่งเขียวแรก) ▼ จุดขาย (แท่งแดงแรก)
- ป้ายโซนปัจจุบัน เช่น `RED SELL` และอยู่โซนนี้มากี่วัน
- กราฟวาดไล่จากซ้ายไปขวาทีละจอ มีแสงกวาด และจุดราคาล่าสุดเต้นตลอด

![chart](docs/chart.png)

สูตรตรงกับ [CDC ActionZone V3 2020](https://www.tradingview.com/script/rGpAOoLi-CDC-ActionZone-V3-2020/) (open source): EMA12/EMA26 ของราคาปิด

| สี | เงื่อนไข | ความหมาย |
|---|---|---|
| 🟢 เขียว | EMA12 > EMA26 และราคา > EMA12 | Buy |
| 🟡 เหลือง | EMA12 > EMA26, EMA26 < ราคา < EMA12 | Pre-sell 1 |
| 🟠 ส้ม | EMA12 > EMA26, ราคา < ทั้งสองเส้น | Pre-sell 2 |
| 🔴 แดง | EMA12 < EMA26 และราคา < EMA12 | Sell |
| 🩵 ฟ้า | EMA12 < EMA26, EMA12 < ราคา < EMA26 | Pre-buy 1 |
| 🔵 น้ำเงิน | EMA12 < EMA26, ราคา > ทั้งสองเส้น | Pre-buy 2 |

แท่งของวันนี้ใช้ราคาล่าสุด (ยังไม่ปิดแท่ง) เหมือนที่เห็นบน TradingView แบบ realtime
*ไม่ใช่คำแนะนำการลงทุน*

### ลูกเล่นอื่นๆ

| เอฟเฟกต์ | |
|---|---|
| ตัวเลขเปลี่ยน: หมุนแบบ odometer แฟลชเขียว (ขึ้น) / แดง (ลง) | ![roll](docs/fx-roll-up.gif) |
| เจอ block ใหม่: แฟลช + วงคลื่น + "NEW BLOCK!" | ![block](docs/fx-new-block.gif) |

ค่าเริ่มต้นส่งแต่ละจอเป็น **ภาพนิ่ง** (`ANIMATION=still`): เลขเปลี่ยนทันที ไม่ขึ้น "loading" และเครื่องแทบไม่ต้องทำงาน
ตอนเลขเปลี่ยนจะหมุนผ่านภาพนิ่งสั้นๆ 4 ภาพ และข้อมูลท้ายจอสลับหน้าทุก 20 วินาที

ถ้าอยากได้แสงวิ่งผ่านตัวเลข, glow หายใจ และไอคอนขยับ ให้ตั้ง `ANIMATION=loop`
แลกกับการที่ Times Gate จะขึ้น "loading" ระหว่างรับเฟรมทุกครั้งที่เลขเปลี่ยน และเครื่องทำงานหนักกว่ามาก

---

## ออกแบบให้ใช้ได้ตลอดไป

โปรเจกต์นี้ตั้งใจให้ทำงานต่อได้เองแม้ไม่มีคนดูแล

- **ไม่มี server กลาง:** ทุกเครื่องรันเองในบ้าน ไม่มีบัญชี ไม่มี API key ไม่มีค่ารายเดือน
- **ข้อมูลมีสำรองทุกตัว:** ราคา Coinbase → Kraken → Bitstamp → mempool, ข้อมูล chain mempool.space → Blockstream, แท่งเทียน Kraken → Bitstamp → Coinbase ถ้าแหล่งไหนล่ม จะสลับไปตัวถัดไปเอง
- **Don't trust, verify:** ตั้ง `MEMPOOL_API` ให้ชี้ไปที่ mempool ของโหนดตัวเองได้ (Umbrel / Start9 / myNode)
- **ไฟล์ติดตั้งเก็บถาวรบน GitHub:** Windows zip ใน Releases และ Docker image บน GHCR ทั้งสองแบบ build อัตโนมัติด้วย GitHub Actions
- **CI ตรวจทุกสัปดาห์:** ทดสอบสูตรและเรนเดอร์จากข้อมูลจริง ถ้า API ข้างนอกเปลี่ยนจะรู้ทันที
- **MIT license:** fork ต่อ แก้ไข หรือแจกต่อได้เลย ถ้า repo นี้หายไป สำเนาที่ใครก็ได้ fork ไว้ก็ใช้แทนได้ทันที
- **การค้นหาอัตโนมัติพึ่ง cloud ของ Divoom** ถ้าบริการนั้นปิด ก็ยังพิมพ์ IP เองได้ (ดูใน router)

---

## Deploy เป็น public web (ไม่บังคับ)

ใช้ทำหน้าเว็บ live ให้คนอื่นดู (หน้าเดียวกับ http://localhost:8080) โดย cloud ส่งเข้า Divoom ในบ้านใครไม่ได้
Divoom ยังต้องมีเครื่องในบ้านคอยส่งภาพตามวิธีติดตั้งด้านบน

- **Render (ฟรี):** https://render.com/deploy?repo=https://github.com/saranpol/divoom (อ่าน `render.yaml` และปิดหน้า setup ให้อัตโนมัติ)
- **Google Cloud Run:**
  ```bash
  gcloud run deploy btc-times-gate --source . --region asia-southeast1 --allow-unauthenticated --set-env-vars SETUP=off
  ```

---

## ตั้งค่าเพิ่มเติม

ตั้งได้ทั้งในหน้า `/setup` หรือผ่าน environment variable / ไฟล์ `.env` (ดู [.env.example](.env.example))
ค่าที่บันทึกจากหน้า setup จะเก็บใน `settings.json` และมีลำดับความสำคัญสูงกว่า env

| ตัวแปร | ค่าเริ่มต้น | ความหมาย |
|---|---|---|
| `DIVOOM_IP` / `DIVOOM_TOKEN` | | IP และ LocalToken ของ Times Gate |
| `DIVOOM_PORT` / `DIVOOM_PATH` | `80` / `/post` | HW 402: `9000` / `/divoom_api` |
| `SCREEN_ORDER` | `0,1,2,3,4` | LCD index ของแต่ละจอจากซ้ายไปขวา |
| `DIVOOM_BRIGHTNESS` | | 0-100 |
| `CHART_EVERY` / `CHART_SECONDS` / `CHART_DAYS` | `900` / `20` / `90` | กราฟทุกกี่วินาที (0 = ปิด), โชว์นานเท่าไร, ย้อนหลังกี่วัน |
| `PUSH_INTERVAL` | `15` | ตรวจข้อมูลใหม่ทุกกี่วินาที |
| `INFO_REFRESH` | `60` | ถ้าเปลี่ยนแค่ตัวหนังสือเล็ก จะส่งซ้ำห่างกันอย่างน้อยกี่วินาที |
| `ANIMATION` | `still` | `still` = ภาพนิ่ง ไม่ขึ้น loading, `loop` = แอนิเมชันวนลูป |
| `PAGE_SECONDS` | `20` | (`still`) เวลาต่อหน้าของข้อมูลท้ายจอ |
| `FRAMES` / `FRAME_MS` | `24` / `200` | (`loop`) เฟรมต่อลูป (สูงสุด 59) และความเร็ว |
| `TRANSITIONS` | `on` | เอฟเฟกต์หมุนตัวเลข + block ใหม่ |
| `MEMPOOL_API` | `https://mempool.space/api` | ชี้ไปโหนดตัวเองได้ เช่น `http://umbrel.local:3006/api` |
| `DIVOOM_MODE` / `PUBLIC_URL` | `frames` | `url` = ให้ Divoom โหลด GIF จาก `PUBLIC_URL` เอง (ทดลอง) |
| `PORT` / `DATA_DIR` / `SETUP` | `8080` / โฟลเดอร์แอป / `on` | พอร์ตเว็บ, ที่เก็บ settings, ปิดหน้า setup (`off`) |
| `HOST` | `127.0.0.1` | `0.0.0.0` = ให้มือถือ/เครื่องอื่นในบ้านเปิดหน้าเว็บได้ (Docker ตั้งให้แล้ว) |

## คำสั่ง

| คำสั่ง | ทำอะไร |
|---|---|
| `npm start` | หน้าเว็บ + หน้า setup + ส่งเข้า Divoom |
| `npm run push` | ส่งเข้า Divoom อย่างเดียว (`-- --once` = ครั้งเดียว) |
| `npm run probe` | ค้นหา Divoom + ทดสอบ + แสดงเลข LCD บนจอ |
| `npm run render` | เรนเดอร์ทุกจอ กราฟ และตัวอย่างราคาแบบต่างๆ ลง `out/` |
| `npm run fake-gate` | Times Gate จำลองไว้ทดสอบโดยไม่มีเครื่องจริง |
| `npm test` | ทดสอบสูตร CDC และการจัดตัวเลข |

## แก้ปัญหา

- **ค้นหาไม่เจอ:** คอมต้องอยู่ Wi-Fi เดียวกับ Divoom ถ้ายังไม่เจอ ให้ดู IP ในแอป Divoom หรือใน router แล้วพิมพ์เอง
- **`DeviceToken is err`:** LocalToken ผิด ต้องเป็นตัวเลขล้วน
- **ขึ้น "loading" ตอนเลขเปลี่ยน:** ใช้ `ANIMATION=still` (ค่าเริ่มต้นตั้งแต่ v1.1.0)
- **Divoom ช้า หรือรีบูตเอง:** ใช้ `ANIMATION=still` ถ้ายังเป็น ให้ยืดเวลา `CHART_EVERY`
  โปรแกรมส่งทีละคำสั่ง เว้นช่วงให้เครื่องพัก และถ้าเครื่องไม่ตอบจะรอนานขึ้นเรื่อยๆ ก่อนลองใหม่
- **Divoom หลุด Wi-Fi ขึ้นหน้า connecting บ่อย:** มักเกิดจาก Wi-Fi ไม่ใช่จากโปรแกรม
  ต่อ Divoom กับชื่อ Wi-Fi 2.4GHz โดยเฉพาะ ถ้าเป็น mesh ให้วางใกล้ตัวหลัก หรือผูกเครื่องกับจุดกระจายสัญญาณจุดเดียวในแอป router
  ล็อก IP ใน router และใช้ adapter 5V 2A ขึ้นไป ถ้า IP เปลี่ยน โปรแกรมจะหาเครื่องใหม่ให้เอง
- **จอสลับตำแหน่ง:** หน้า setup → ทดสอบ → เลือกลำดับจอใหม่

## สำหรับผู้ดูแล: ออกเวอร์ชันใหม่

```bash
git tag v1.1.0 && git push origin v1.1.0
```

GitHub Actions จะ build Windows zip ขึ้น Releases และ Docker image ขึ้น `ghcr.io/saranpol/divoom` ให้เอง
(ครั้งแรกต้องเข้าไปตั้ง package บน GitHub เป็น **Public** หนึ่งครั้ง: Packages → divoom → Package settings → Change visibility)

## โครงสร้างโค้ด

```
src/data.js            ดึงข้อมูลจากหลายแหล่ง (มีสำรอง) + แท่งเทียนรายวัน/รายสัปดาห์
src/cdc.js             CDC ActionZone V3 (EMA12/26, โซนสี, สัญญาณซื้อขาย)
src/render/screens.js  แปลงข้อมูลเป็น spec ของแต่ละจอ + จัดราคาเป็น 5 หลัก (k/M/B)
src/render/draw.js     วาดเฟรม 128×128
src/render/chart.js    กราฟพาโนรามา 640×128 แบ่งเป็น 5 จอ
src/render/animate.js  ลูปแอนิเมชัน, roll, new block, เข้ารหัส JPEG/GIF
src/divoom.js          client ของ Times Gate local API
src/pusher.js          ส่งเฉพาะจอที่เปลี่ยน + สลับโหมดกราฟ
src/server.js          หน้า preview, หน้า setup, /api, /gif, /chart
packaging/             ตัวสร้าง Windows zip + ไฟล์ .bat
```

ฟอนต์: [Anton](https://github.com/googlefonts/AntonFont) และ [JetBrains Mono](https://github.com/JetBrains/JetBrainsMono) (SIL Open Font License)
CDC ActionZone: แนวคิดจาก [Chaloke.com](https://www.chaloke.com) และ script โดย [piriya33](https://www.tradingview.com/u/piriya33/)
