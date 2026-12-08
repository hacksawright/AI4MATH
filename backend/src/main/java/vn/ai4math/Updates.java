package vn.ai4math;

import java.util.concurrent.CopyOnWriteArrayList;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.mvc.method.annotation.SseEmitter;

@Component
class Updates {
    private record Subscription(String id,SseEmitter emitter) {}
    private final CopyOnWriteArrayList<Subscription> clients = new CopyOnWriteArrayList<>();
    SseEmitter subscribe(String id) {
        var stream = new SseEmitter(120000L);
        var client = new Subscription(id,stream);
        clients.add(client);
        stream.onCompletion(() -> clients.remove(client));
        stream.onTimeout(stream::complete);
        stream.onError(e -> clients.remove(client));
        send(client);
        return stream;
    }
    void changed(String id) {
        for (var client : clients) if (client.id().equals(id)) send(client);
    }
    private void send(Subscription client) {
        try { client.emitter().send(SseEmitter.event().name("changed").data(client.id())); }
        catch (Exception e) { clients.remove(client); client.emitter().complete(); }
    }
}
