package vn.ai4math;

import java.io.IOException;
import java.util.*;
import java.nio.charset.StandardCharsets;
import org.springframework.core.io.FileSystemResource;
import org.springframework.http.*;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@RestController
@RequestMapping("/api/submissions")
class TeacherApi {
    private final SubmissionStore store;
    private final Updates updates;
    private final OcrWorker worker;
    TeacherApi(SubmissionStore store,Updates updates,OcrWorker worker) {
        this.store=store; this.updates=updates; this.worker=worker;
    }
    @GetMapping List<Map<String,Object>> list() {return store.recent();}
    @PostMapping @ResponseStatus(HttpStatus.CREATED)
    Map<String,String> create(@RequestParam("images") List<MultipartFile> files) throws IOException {
        String id=store.create(files);
        for(var page:store.pages(id)) worker.enqueue(id,page.get("id").toString());
        return Map.of("id",id);
    }
    @GetMapping("/{id}") Map<String,Object> get(@PathVariable String id){return store.submission(id);}
    @GetMapping(value="/{id}/events",produces=MediaType.TEXT_EVENT_STREAM_VALUE)
    SseEmitter stream(@PathVariable String id){store.submission(id);return updates.subscribe(id);}
    @GetMapping("/{id}/pages/{page}/image")
    ResponseEntity<FileSystemResource> image(@PathVariable String id,@PathVariable String page){
        var row=store.page(id,page);
        return ResponseEntity.ok().header("X-Content-Type-Options","nosniff")
            .contentType(MediaType.parseMediaType(row.get("mime").toString()))
            .body(new FileSystemResource(store.root.resolve(row.get("submission_id").toString()).resolve(row.get("id").toString())));
    }
    record Edit(String text,Integer revision) {}
    @PutMapping("/{id}/pages/{page}") Map<String,Object> edit(@PathVariable String id,@PathVariable String page,@RequestBody Edit edit) {
        if(edit.text()==null || edit.revision()==null) throw SubmissionStore.bad("Thiếu nội dung hoặc phiên bản.");
        if(store.db.update("UPDATE pages SET edited_text=?,revision=revision+1 WHERE submission_id=? AND id=? AND revision=?",
            edit.text(),id,page,edit.revision())==0) {
            store.page(id,page);
            throw new ResponseStatusException(HttpStatus.CONFLICT,"Trang đã được sửa ở cửa sổ khác. Hãy sao chép phần sửa trước khi tải lại.");
        }
        updates.changed(id);
        return Map.of("revision",edit.revision()+1);
    }
    @PostMapping("/{id}/pages/{page}/retry") void retry(@PathVariable String id,@PathVariable String page){
        if(store.db.update("UPDATE pages SET status='queued',error_message=NULL WHERE submission_id=? AND id=? AND status='failed'",id,page)==1) {
            worker.enqueue(id,page); updates.changed(id);
        } else {store.page(id,page); throw new ResponseStatusException(HttpStatus.CONFLICT,"Chỉ thử lại trang bị lỗi.");}
    }
    @GetMapping("/{id}/export") ResponseEntity<byte[]> export(@PathVariable String id){
        var pages=store.pages(id);
        if(pages.isEmpty()) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        var parts=new ArrayList<String>();
        for(var page:pages){
            String value=(String)(page.get("edited_text")!=null?page.get("edited_text"):page.get("ocr_text"));
            if(value==null || value.isBlank()) throw new ResponseStatusException(HttpStatus.CONFLICT,"Còn thiếu trang "+page.get("page_number"));
            parts.add("Trang "+page.get("page_number")+"\n"+value);
        }
        return ResponseEntity.ok().header("Content-Disposition","attachment; filename=\"AI4Math-"+id+".txt\"")
            .contentType(new MediaType("text","plain",StandardCharsets.UTF_8))
            .body(String.join("\n\n",parts).getBytes(StandardCharsets.UTF_8));
    }
}
