# คู่มือติดตั้ง · ₿ Times Gate Bitcoin

คู่มือนี้สำหรับคนทั่วไป ไม่ต้องเขียนโค้ด ใช้เวลาราว 10 นาที
*(English version below: [Install guide in English](#install-guide-english))*

## ต้องมีอะไรบ้าง

- ✅ **Divoom Times Gate** ที่ตั้งค่ากับ **แอป Divoom บนมือถือ** แล้ว (เครื่องต่อ Wi-Fi บ้าน และเห็นในแอป)
- ✅ **คอมหรือเครื่องที่เปิดทิ้งไว้** ต่อ Wi-Fi/LAN **วงเดียวกับ Divoom** เลือกอย่างใดอย่างหนึ่ง:
  - คอม **Windows** (ง่ายสุด)
  - **Raspberry Pi**, **NAS** (Synology / QNAP) หรือเครื่อง Linux ที่ลง Docker ได้

> ทำไมต้องมีคอม? Divoom รับภาพผ่าน Wi-Fi ในบ้านเท่านั้น จาก internet สั่งตรงไม่ได้
> จึงต้องมีเครื่องหนึ่งในบ้านคอยส่งราคาให้ ไม่มีค่าบริการ ไม่ต้องสมัครอะไร

---

## ขั้นที่ 1: เอา LocalToken จากแอป Divoom

LocalToken คือรหัสตัวเลข (ส่วนใหญ่ 6 หลัก) ที่อนุญาตให้คอมส่งภาพเข้า Divoom ได้

1. เปิด **แอป Divoom** บนมือถือ
2. แตะการ์ด **Times Gate** ในรายการอุปกรณ์
3. เข้า **Settings** (ไอคอน ⚙ หรือ …)
4. แตะ **Device Information** (ข้อมูลอุปกรณ์)
5. จด **LocalToken** ไว้ (อยู่ใต้ IP Address) และจด **IP** ไว้ด้วย เผื่อค้นหาอัตโนมัติไม่เจอ

> ถ้าไม่เห็น LocalToken: อัปเดตแอป Divoom เป็นเวอร์ชันล่าสุด
> ถ้า pair Divoom ใหม่ LocalToken อาจเปลี่ยน ให้มาแก้ในหน้า Setup ใหม่

---

## ขั้นที่ 2A: ติดตั้งบน Windows

1. ไปที่ **https://github.com/saranpol/divoom/releases/latest**
2. ใต้หัวข้อ **Assets** กดโหลด **`BTC-Times-Gate-Setup-….exe`**
3. ดับเบิลคลิกไฟล์ที่โหลดมา
   - ถ้าขึ้นหน้าจอสีน้ำเงิน *"Windows protected your PC"* ให้กด **More info → Run anyway**
     (ขึ้นเพราะโปรแกรมฟรีนี้ไม่ได้ซื้อใบรับรองจาก Microsoft โค้ดทั้งหมดเปิดให้ตรวจได้บน GitHub)
4. กด **Next → Install → Finish** (ไม่ต้องใช้สิทธิ์ admin)
   - ติ๊ก **Start automatically when I sign in to Windows** ไว้ (ค่าเริ่มต้น) จะได้รันเองทุกครั้งที่เปิดคอม
5. เบราว์เซอร์จะเปิดหน้า **Setup** ให้เอง ไปต่อที่ [ขั้นที่ 3](#ขั้นที่-3-ตั้งค่าในหน้า-setup)

หลังติดตั้งจะมี:
- ไอคอน **BTC Times Gate** บน Desktop และใน Start Menu กดเมื่อไรก็เปิดหน้าดูราคาหรือหน้าตั้งค่า
- **Stop BTC Times Gate** ใน Start Menu ไว้หยุดโปรแกรม
- โปรแกรมทำงานเงียบๆ เบื้องหลัง ไม่มีหน้าต่างค้าง
- ถอนได้ที่ **Settings → Apps → Installed apps → BTC Times Gate → Uninstall**

**อัปเดตเวอร์ชันใหม่:** โหลด Setup ตัวใหม่มาติดตั้งทับได้เลย ค่าที่ตั้งไว้ไม่หาย

<details><summary>ไม่อยากติดตั้ง? ใช้แบบ portable (zip)</summary>

โหลด `BTC-Times-Gate-…-windows-x64.zip` → คลิกขวา **Extract All…** → ดับเบิลคลิก `start.bat` (ต้องเปิดหน้าต่างดำค้างไว้)
อยากให้รันเองตอนเปิดคอม: `autostart-on.bat` (ยกเลิก: `autostart-off.bat`)
</details>

---

## ขั้นที่ 2B: ติดตั้งบน Raspberry Pi / Linux (Docker)

ถ้ายังไม่มี Docker ให้ลงก่อน:

```bash
curl -fsSL https://get.docker.com | sh
```

แล้วรัน:

```bash
sudo docker run -d --name btc-gate --restart unless-stopped \
  -p 8080:8080 -v btc-gate:/data ghcr.io/saranpol/divoom:latest
```

แล้วเปิดเบราว์เซอร์จากมือถือหรือคอมในบ้าน ไปที่ `http://<IP ของ Pi>:8080/setup` แล้วไปต่อที่ [ขั้นที่ 3](#ขั้นที่-3-ตั้งค่าในหน้า-setup)

**อัปเดตเป็นเวอร์ชันใหม่:**

```bash
sudo docker pull ghcr.io/saranpol/divoom:latest && sudo docker rm -f btc-gate && \
sudo docker run -d --name btc-gate --restart unless-stopped -p 8080:8080 -v btc-gate:/data ghcr.io/saranpol/divoom:latest
```

(ค่าที่ตั้งไว้เก็บใน volume `btc-gate` ไม่หายตอนอัปเดต)

## ขั้นที่ 2C: ติดตั้งบน Synology NAS

1. เปิด **Container Manager** (DSM 7.2+) หรือ **Docker** (DSM รุ่นเก่า)
2. **Registry** → ค้นหา `ghcr.io/saranpol/divoom` → Download tag `latest`
   (ถ้าค้นไม่เจอ: **Image → Add → Add from URL** แล้วใส่ `ghcr.io/saranpol/divoom:latest`)
3. **Image** → เลือก image แล้วกด **Run**
   - เปิด **Enable auto-restart**
   - **Port settings:** Local port `8080` → Container port `8080`
   - **Volume:** สร้างโฟลเดอร์ เช่น `docker/btc-gate` แล้ว mount ไปที่ `/data`
4. เปิด `http://<IP ของ NAS>:8080/setup` แล้วไปต่อที่ขั้นที่ 3

---

## ขั้นที่ 3: ตั้งค่าในหน้า Setup

1. กด **🔍 ค้นหาอัตโนมัติ** แล้ว **Times Gate** จะขึ้นมา ให้กดเลือก (IP จะถูกกรอกให้)
   - ถ้าไม่เจอ ให้พิมพ์ IP ที่จดจากแอปในขั้นที่ 1 เอง
2. ใส่ **LocalToken** จากขั้นที่ 1
3. กด **ทดสอบ** แต่ละจอของ Divoom จะขึ้นเลขใหญ่ 0-4
4. ที่หัวข้อ **เรียงจอ** ให้เลือกเลขตามที่เห็นบนจอ **จากซ้ายไปขวา** (ส่วนใหญ่คือ 0 1 2 3 4 อยู่แล้ว)
5. ปรับ **ความสว่าง** และ **กราฟ CDC** ได้ตามชอบ
6. กด **💾 บันทึกและเริ่มแสดงผล** ราคาจะขึ้นจอภายในไม่กี่วินาที 🎉

ด้านบนของหน้า Setup จะมีจุดสถานะ: 🟢 **เชื่อมต่อแล้ว** · 🔴 ต่อไม่ได้ (แสดงสาเหตุให้)

---

## เคล็ดลับให้ใช้ได้ยาวๆ

- **ล็อก IP ของ Divoom ใน router** (DHCP reservation / Static lease) จะได้ไม่ต้องตั้งค่าใหม่เมื่อ IP เปลี่ยน
- **ใช้แอป Divoom ต่อได้ตามปกติ** ถ้าเปลี่ยนหน้าจอจากแอป ราคาจะกลับมาเองภายในไม่กี่นาที
  (โปรแกรมส่งทุกจอใหม่ทุกครั้งที่สลับกราฟ CDC และทุก 30 นาที)
- **เปิด Divoom ใหม่:** รอราว 1 นาทีให้เครื่องต่อ cloud ของ Divoom ก่อน ราคาจะกลับมาเอง
- **คอมต้องเปิดอยู่** ถ้าปิดคอม จอจะค้างที่ภาพสุดท้าย พอเปิดคอมก็ส่งต่อเอง
- **ดูราคาบนมือถือ:** หน้า Setup → "ใครเปิดหน้าเว็บนี้ได้บ้าง" → เลือก **มือถือ/เครื่องอื่นในบ้านด้วย** แล้วเปิด `http://<IP ของคอม>:8080` จากมือถือ
  (Windows จะถาม Firewall ครั้งเดียว ให้ติ๊ก Private networks → Allow ส่วนค่าเริ่มต้นเปิดได้เฉพาะคอมเครื่องนี้ จึงไม่มีหน้าต่างถามเลย)

## ปัญหาที่พบบ่อย

| อาการ | วิธีแก้ |
|---|---|
| ค้นหาอัตโนมัติไม่เจอ | คอมต้องต่อ Wi-Fi/LAN วงเดียวกับ Divoom ถ้ายังไม่เจอ ให้พิมพ์ IP เองจากแอป Divoom |
| ขึ้น `DeviceToken is err` | LocalToken ผิด ให้ดูใหม่ในแอป (ขั้นที่ 1) |
| ทดสอบแล้วต่อไม่ได้ / timeout | IP ผิดหรือเปลี่ยนไปแล้ว ให้กดค้นหาใหม่ |
| ขึ้น "loading" ตอนเลขเปลี่ยน | หน้า Setup → แบบการแสดงผล → **ภาพนิ่ง** (ค่าเริ่มต้นตั้งแต่ v1.1.0) |
| จอค้าง "loading" | Start Menu → Stop BTC Times Gate แล้วเปิด BTC Times Gate ใหม่ |
| ตัวเลขสลับที่กัน | หน้า Setup → ทดสอบ → เลือกลำดับจอใหม่ |
| Divoom ช้า หรือรีบูตเอง | หน้า Setup → แบบการแสดงผล → **ภาพนิ่ง** และตั้งกราฟ CDC ให้ห่างขึ้น |
| Divoom หลุด Wi-Fi ขึ้นหน้า connecting บ่อย | ต่อกับชื่อ Wi-Fi 2.4GHz, ถ้าใช้ mesh ให้วางใกล้ตัวหลัก, ล็อก IP ใน router, ใช้ adapter 5V 2A ขึ้นไป |
| หน้า Setup ขึ้นว่าใช้ได้เฉพาะ LAN | ต้องเปิดจากเครื่องในบ้าน ไม่ใช่ผ่าน internet |

## ถอนการติดตั้ง

- **Windows (Setup):** Settings → Apps → Installed apps → BTC Times Gate → Uninstall
- **Windows (zip):** ดับเบิลคลิก `autostart-off.bat` ปิดหน้าต่างดำ แล้วลบโฟลเดอร์ทิ้ง
- **Docker:** `sudo docker rm -f btc-gate && sudo docker volume rm btc-gate`

Divoom จะกลับไปใช้งานจากแอปได้ตามปกติ (เลือกหน้าจอใหม่จากแอป)

---

# Install guide (English)

About 10 minutes, no coding.

**You need:** a Divoom **Times Gate** already set up in the **Divoom phone app**, and a computer that stays on, on the **same Wi-Fi/LAN** (Windows PC, Raspberry Pi, or a NAS with Docker).
Why a computer? The Times Gate only accepts pictures over your home network, so something at home has to send the price. No account, no fees.

### 1. Get the LocalToken from the Divoom app

Divoom app → tap your **Times Gate** → **Settings** (⚙ or …) → **Device Information** → note the **LocalToken** (under the IP address) and the **IP**.
Not there? Update the app. Re-pairing the gate may change the token.

### 2A. Windows

1. Download **`BTC-Times-Gate-Setup-….exe`** from **https://github.com/saranpol/divoom/releases/latest**
2. Run it. On *"Windows protected your PC"* click **More info → Run anyway** (free app, not code-signed; the source is public).
3. **Next → Install → Finish**. No admin rights needed. Keep *Start automatically when I sign in* ticked.
4. The Setup page opens in your browser. (By default only this PC can open it, so there is no firewall prompt.)

You get a **BTC Times Gate** icon (desktop + Start menu), a **Stop** shortcut, and it runs quietly in the background. Uninstall from Settings → Apps. To update, just run the newer Setup over it; your settings stay.
Prefer no install? Use the portable `…-windows-x64.zip`: Extract All, then `start.bat`.

### 2B. Raspberry Pi / Linux / NAS (Docker)

```bash
sudo docker run -d --name btc-gate --restart unless-stopped \
  -p 8080:8080 -v btc-gate:/data ghcr.io/saranpol/divoom:latest
```

Open `http://<device IP>:8080/setup`. On Synology use Container Manager with image `ghcr.io/saranpol/divoom:latest`, port 8080 → 8080, a folder mounted at `/data`, auto-restart on.

### 3. Setup page

1. **Find automatically**, then pick your Times Gate (or type the IP)
2. Enter the **LocalToken**
3. **Test**: each screen shows 0-4. Set the **screen order** to what you see, left to right
4. **Save**. The price appears within seconds.

Tips: keep **Display style = Still pictures** (no "loading", light on the device); if the gate keeps dropping off Wi-Fi, join it to a 2.4 GHz network and keep it close to the main mesh node; reserve the gate's IP in your router; keep using the Divoom app as usual (the price comes back within minutes); after the gate powers on, give it a minute.
