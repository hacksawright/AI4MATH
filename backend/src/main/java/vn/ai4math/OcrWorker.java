package vn.ai4math;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.annotation.PreDestroy;
import java.net.URI;
import java.net.http.*;
import java.nio.file.Path;
import java.time.Duration;
import java.util.concurrent.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;

@Service
class OcrWorker {
    private final SubmissionStore store;
    private final Updates updates;
    private final ObjectMapper json;
    private final String endpoint, key;
    private final HttpClient http = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(15)).build();
    private final ExecutorService queue = Executors.newSingleThreadExecutor();

    OcrWorker(SubmissionStore store, Updates updates, ObjectMapper json,
              @Value("${app.ocr-url}") String endpoint, @Value("${app.ocr-key}") String key) {
        this.store=store; this.updates=updates; this.json=json;
        this.endpoint=endpoint.replaceAll("/+$",""); this.key=key;
    }
    @EventListener(ApplicationReadyEvent.class)
    void recover() {
        store.db.update("UPDATE pages SET status='failed',error_message=? WHERE status IN ('queued','processing')",
            "Lượt đọc trước bị ngắt. Hãy thử lại trang này.");
    }
    @PreDestroy void close() { queue.shutdownNow(); }

    void enqueue(String batch,String page) { queue.submit(() -> process(batch,page)); }

    private void process(String batch,String page) {
        int claimed=store.db.update("UPDATE pages SET status='processing',error_message=NULL WHERE id=? AND submission_id=? AND status='queued'",page,batch);
        if (claimed==0) return;
        updates.changed(batch);
        try {
            if (endpoint.isBlank() || key.isBlank()) throw new OcrFailure("Chưa cấu hình OCR_URL hoặc OCR_API_KEY ở backend.");
            var meta=store.page(batch,page);
            Path image=store.root.resolve(batch).resolve(page);
            var request=HttpRequest.newBuilder(URI.create(endpoint+"/ocr/"+batch+"/"+page+"?page_number="+meta.get("page_number")))
                .timeout(Duration.ofMinutes(4)).header("Content-Type",meta.get("mime").toString())
                .header("X-API-Key",key).header("ngrok-skip-browser-warning","1")
                .POST(HttpRequest.BodyPublishers.ofFile(image)).build();
            var response=http.send(request,HttpResponse.BodyHandlers.ofString());
            if(response.statusCode()!=200) throw new OcrFailure("Dịch vụ OCR trả lỗi HTTP "+response.statusCode()+".");
            var result=json.readTree(response.body());
            if(!page.equals(result.path("page_id").asText()) || !batch.equals(result.path("submission_id").asText())
                || result.path("page_number").asInt()!=((Number)meta.get("page_number")).intValue()
                || !result.path("ocr_text").isTextual() || result.path("ocr_text").asText().isBlank())
                throw new OcrFailure("Kết quả OCR trống hoặc không khớp trang.");
            store.db.update("UPDATE pages SET status='completed',ocr_text=? WHERE id=?",result.get("ocr_text").asText(),page);
        } catch(Exception e) {
            if(e instanceof InterruptedException) Thread.currentThread().interrupt();
            String message=e instanceof OcrFailure ? e.getMessage() : "Không đọc được trang. Kiểm tra dịch vụ OCR rồi thử lại.";
            store.db.update("UPDATE pages SET status='failed',error_message=? WHERE id=?",message,page);
        } finally { updates.changed(batch); }
    }
    private static class OcrFailure extends Exception { OcrFailure(String message){super(message);} }
}
