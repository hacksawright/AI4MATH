package vn.ai4math;

import java.io.*;
import java.nio.file.*;
import java.util.*;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;

@Service
class SubmissionStore {
    final JdbcTemplate db;
    final Path root;
    private final TransactionTemplate transactions;

    SubmissionStore(JdbcTemplate db, TransactionTemplate transactions, @Value("${app.images}") String directory) {
        this.db = db;
        this.transactions = transactions;
        root = Path.of(directory).toAbsolutePath().normalize();
    }

    String create(List<MultipartFile> files) throws IOException {
        if (files == null || files.isEmpty()) throw bad("Hãy chọn ít nhất một ảnh.");
        String batch = UUID.randomUUID().toString();
        List<Upload> uploads = new ArrayList<>();
        Path directory = root.resolve(batch);
        Files.createDirectories(directory);
        try {
            for (MultipartFile file : files) {
                String mime;
                try (InputStream in = file.getInputStream()) {
                    byte[] h = in.readNBytes(8);
                    if (Arrays.equals(h, new byte[]{-119,80,78,71,13,10,26,10})) mime = "image/png";
                    else if (h.length >= 3 && h[0] == -1 && h[1] == -40 && h[2] == -1) mime = "image/jpeg";
                    else throw bad("Vui lòng chọn ảnh JPG hoặc PNG.");
                }
                String id = UUID.randomUUID().toString();
                String name = Objects.toString(file.getOriginalFilename(), "Ảnh");
                uploads.add(new Upload(id, name.substring(0, Math.min(name.length(), 255)), mime));
                file.transferTo(directory.resolve(id));
            }
            transactions.executeWithoutResult(tx -> {
                db.update("INSERT INTO submissions(id) VALUES (?)", batch);
                int number = 0;
                for (Upload u : uploads) {
                    db.update("INSERT INTO pages(id,submission_id,page_number,filename,mime,status) VALUES (?,?,?,?,?,'queued')",
                        u.id(), batch, ++number, u.name(), u.mime());
                }
            });
            return batch;
        } catch (Exception ex) {
            for (Upload u : uploads) Files.deleteIfExists(directory.resolve(u.id()));
            Files.deleteIfExists(directory);
            throw ex;
        }
    }

    Map<String,Object> submission(String id) {
        var rows = db.queryForList("SELECT id,CAST(UNIX_TIMESTAMP(created_at)*1000 AS UNSIGNED) AS created_at FROM submissions WHERE id=?", id);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND, "Không tìm thấy bài.");
        var result = new LinkedHashMap<>(rows.get(0));
        result.put("pages", pages(id));
        return result;
    }
    List<Map<String,Object>> pages(String id) {
        return db.queryForList("SELECT * FROM pages WHERE submission_id=? ORDER BY page_number", id);
    }
    List<Map<String,Object>> recent() {
        return db.queryForList("""
            SELECT s.id,CAST(UNIX_TIMESTAMP(s.created_at)*1000 AS UNSIGNED) AS created_at,COUNT(*) AS page_count,
                   MAX(CASE WHEN p.page_number=1 THEN p.id END) AS cover_id,
                   MAX(CASE WHEN p.page_number=1 THEN p.filename END) AS title
            FROM submissions s JOIN pages p ON p.submission_id=s.id
            GROUP BY s.id,s.created_at ORDER BY s.created_at DESC
            """);
    }
    Map<String,Object> page(String id, String page) {
        var rows = db.queryForList("SELECT * FROM pages WHERE submission_id=? AND id=?", id, page);
        if (rows.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND,"Không tìm thấy trang.");
        return rows.get(0);
    }
    static ResponseStatusException bad(String reason) {
        return new ResponseStatusException(HttpStatus.BAD_REQUEST, reason);
    }
    private record Upload(String id,String name,String mime) {}
}
