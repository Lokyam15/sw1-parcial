package backend_sprint.backend_sprint.modules.Inteligencia_y_Comunicacion.Controller;


import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import backend_sprint.backend_sprint.modules.Inteligencia_y_Comunicacion.service.ReporteDinamicoService;

import java.util.Map;

@RestController
@RequestMapping("/api/v1/analytics")
public class AnaliticaReporteController {

    private final ReporteDinamicoService reporteService;

    public AnaliticaReporteController(ReporteDinamicoService reporteService) {
        this.reporteService = reporteService;
    }

    @GetMapping("/reporte-inteligente")
    public ResponseEntity<Map<String, Object>> obtenerReporteInteligente(@RequestParam String prompt) {
        System.out.println("🤖 [JARVIS NLP] Procesando requerimiento de reporte: " + prompt);
        Map<String, Object> reporte = reporteService.procesarYGenerarReporte(prompt);
        return ResponseEntity.ok(reporte);
    }
}