# AI4Math · Không gian giáo viên

Hai màn hình cho phép gửi bài viết tay nhiều trang, theo dõi OCR theo từng ảnh và đối chiếu văn bản với ảnh gốc. React + TypeScript + Vite phục vụ giao diện. Spring Boot phụ trách dữ liệu và gọi notebook Kaggle qua ngrok. MySQL giữ thứ tự trang, bản OCR, bản sửa và trạng thái. Ảnh gốc nằm trong thư mục của backend.

## 1. Mở dịch vụ OCR trên Kaggle

1. Import [notebook OCR](notebooks/ai4math_ocr.ipynb) vào Kaggle, bật Internet và GPU.
2. Tạo Kaggle Secrets `NGROK_AUTHTOKEN` và `OCR_API_KEY`, bật quyền đọc của notebook. Dùng một chuỗi ngẫu nhiên riêng cho `OCR_API_KEY`. Token ngrok chỉ dùng trên Kaggle.
3. Chạy các ô từ trên xuống. Ô cuối in ra `OCR_URL` dạng `https://…ngrok…`. Giữ phiên notebook hoạt động.
4. Đặt URL đó và cùng giá trị `OCR_API_KEY` ở backend. Mỗi khi mở phiên tunnel mới, kiểm tra URL và cập nhật cấu hình local nếu URL đổi.

Notebook nạp `trunghlt/senocr-vi-htr` trên `VietAlphaLabs/SenOCR-Vi`. Phiên bản đầu đọc nguyên ảnh. Độ chính xác với công thức và nhiều dòng cần được đo trên bài thực tế. Model card của adapter ghi mục đích nghiên cứu/phi thương mại. [Hướng dẫn của tác giả](https://huggingface.co/trunghlt/senocr-vi-htr)

## 2. Chạy MySQL và backend

Cần Java 17 trở lên, Maven, MySQL 8. Ví dụ dưới đây tạo một database và tài khoản mới trong MySQL. Thay mật khẩu mẫu bằng mật khẩu riêng.

```sql
CREATE DATABASE ai4math CHARACTER SET utf8mb4;
CREATE USER 'ai4math'@'localhost' IDENTIFIED BY 'your-local-password';
GRANT SELECT, INSERT, UPDATE, CREATE, REFERENCES ON ai4math.* TO 'ai4math'@'localhost';
```

Trong PowerShell tại thư mục dự án:

```powershell
cd backend
if (!(Test-Path .env)) { Copy-Item .env.example .env }
notepad .env
mvn spring-boot:run
```

Spring tạo bảng khi khởi động, lắng nghe tại `127.0.0.1:8081`. Nếu MySQL local dùng caching_sha2_password và báo “Public Key Retrieval is not allowed”, cấu hình TLS của MySQL hoặc thêm `&allowPublicKeyRetrieval=true` cho kết nối local tin cậy. Ảnh lưu dưới `backend/.data/images` khi chạy từ thư mục backend. Có thể đặt `IMAGE_DIR` thành đường dẫn tuyệt đối. Để giữ toàn bộ bài, sao lưu cả thư mục ảnh và MySQL.

## 3. Mở hai màn hình

Dùng Node 22.12+ hoặc Node 24. Mở một terminal khác tại thư mục dự án:

```powershell
cd frontend
npm ci
npm run dev
```

Mở **http://localhost:5173**. Vite chuyển tiếp `/api` tới Spring Boot. Để dùng cổng backend khác, đặt `PORT` khi chạy Spring và đặt `BACKEND_URL` khi chạy Vite.

Để thử chụp ảnh trên điện thoại, dùng cùng Wi-Fi tin cậy, chạy `npm run dev -- --host 0.0.0.0` rồi mở địa chỉ **Network** mà Vite hiển thị. Nút **Chụp thêm trang** dùng camera hoặc bộ chọn ảnh tùy trình duyệt và thiết bị. Web dành cho thử nghiệm local; mọi máy truy cập được giao diện đều có thể mở bài đã lưu. Tránh công khai giao diện qua tunnel. Chỉ API OCR của notebook dùng ngrok.

### Thử một bài

1. Chọn ảnh JPG/PNG hoặc chụp thêm, xếp trang bằng kéo thả hay nút lên/xuống rồi nhấn **Gửi bài**. Mỗi file tối đa 20 MB, tổng request tối đa 160 MB.
2. Trang đối chiếu hiển thị trạng thái từng trang. Khi OCR xong, sửa văn bản ngay cạnh ảnh và chờ **Đã lưu**. Có thể đóng tab trong khi backend tiếp tục đọc các trang còn lại.
3. Nếu một trang lỗi, chọn **Thử lại trang này** hoặc nhập tay. OCR chạy lại chỉ cập nhật bản OCR gốc, giữ phần giáo viên đã sửa.
4. Mở lại qua **Bài gần đây**. Khi mọi trang đều có văn bản và đã lưu, chọn **Tải văn bản cả bài** để tải TXT UTF-8 theo thứ tự trang.

### Giao tiếp giữa các phần

- Trình duyệt gửi một request multipart `POST /api/submissions` với các trường `images` lặp lại theo thứ tự. Backend trả `201 {"id":"…"}` và đưa các trang vào hàng đợi một worker.
- Backend gửi từng ảnh dạng bytes (Content-Type `image/jpeg` hoặc `image/png`) qua `POST /ocr/{submission_id}/{page_id}?page_number=1`. Dịch vụ yêu cầu header `X-API-Key`.
- Kaggle trả JSON có `submission_id`, `page_id`, `page_number`, `status` và `ocr_text`. Backend kiểm tra định danh trước khi ghi kết quả.
- Giao diện nhận sự kiện SSE `changed` tại `GET /api/submissions/{id}/events` và lấy trạng thái mới từ Spring. Bản sửa dùng số phiên bản để phát hiện hai cửa sổ cùng sửa một trang.
- Xuất TXT dùng `GET /api/submissions/{id}/export`, ưu tiên bản đã sửa, sau đó là OCR gốc. Trang trống trả HTTP 409 ngay cả khi gọi API trực tiếp.

Kiểm tra build bằng `npm run build` ở `frontend/` và `mvn package` ở `backend/`.
