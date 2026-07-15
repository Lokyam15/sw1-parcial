import { Component, OnInit } from '@angular/core';
import { AnalyticsService, DashboardData } from '../Analytics/service/analytics.service';
import { NgApexchartsModule } from 'ng-apexcharts'; // 👈 1. Importar esto
import { CommonModule } from '@angular/common'; // Asegúrate de tener CommonModule para el *ngIf y *ngFor
import { FormsModule } from '@angular/forms';



interface JarvisResponse {
  analisis_rendimiento?: {
    asistente?: string;
    cuello_de_botella?: string;
    reconocimiento?: string;
    sugerencias_mejora?: string[];
    estado_sistema?: string;
    estabilidad_confirmada?: string;
  };
}




@Component({
  selector: 'app-dashboard',
  standalone: true, // Si dice true, el import de abajo es OBLIGATORIO
  imports: [CommonModule, NgApexchartsModule, FormsModule], // 👈 2. Agregarlo aquí
  templateUrl: './dashboard.html',
})

export class DashboardComponent implements OnInit {
  

  // REPORTES DINAMICOS ====================
  public promptReporte: string = '';
  public isGeneratingReport = false;
  public reporteDinamicoData: any[] = [];
  public reporteColumnas: string[] = [];
  public mensajeReporte: string = '';




  
  public chartFuncionarios: any;
  
  
  public chartPoliticas: any;

  public jarvisData: JarvisResponse | null = null;
  public jarvisMessage: string = '';
  public anomaliesDetected: any[] = [];
  public isScanning = false;

  constructor(private analyticsService: AnalyticsService) {
    this.initEmptyCharts();
  }

  ngOnInit(): void {
    this.loadData();
  }

  initEmptyCharts() {
    // Configuración base con estética oscura y acentos neón
    this.chartFuncionarios = {
      series: [{ name: "Tareas Completadas", data: [] }],
      chart: { type: "bar", height: 350, foreColor: '#a1a1aa', toolbar: { show: false } },
      plotOptions: { bar: { horizontal: true, borderRadius: 4 } },
      dataLabels: { enabled: false },
      xaxis: { categories: [] },
      colors: ['#10b981'], // Verde esmeralda
      theme: { mode: 'dark' }
    };

    this.chartPoliticas = {
      series: [],
      chart: { type: "donut", height: 350, foreColor: '#a1a1aa' },
      labels: [],
      colors: ['#8b5cf6', '#3b82f6', '#10b981', '#f59e0b', '#ef4444'], // Paleta moderna
      stroke: { width: 0 },
      theme: { mode: 'dark' }
    };
  }

  loadData() {
    this.analyticsService.getDashboardData().subscribe({
      next: (data: DashboardData) => {
        // 1. Llenar gráfico de Funcionarios
        const funcNames = data.topOfficials.map(item => item.name);
        const funcCounts = data.topOfficials.map(item => item.count);
        
        this.chartFuncionarios.xaxis.categories = funcNames;
        this.chartFuncionarios.series = [{ name: "Tareas Completadas", data: funcCounts }];

        // 2. Llenar gráfico de Políticas
        const polNames = data.volumeByPolicy.map(item => item.name);
        const polCounts = data.volumeByPolicy.map(item => item.count);

        this.chartPoliticas.labels = polNames;
        this.chartPoliticas.series = polCounts;
      },
      error: (err) => console.error("Error cargando analítica:", err)
    });
  }



  private normalizeJarvisData(raw: any): JarvisResponse {
  // Buscamos el objeto de análisis sin importar si se llama 'informe_rendimiento' o 'analisis_rendimiento'
  const data = raw.analisis_rendimiento || raw.informe_rendimiento || {};
  
  return {
    analisis_rendimiento: {
      asistente: data.asistente || 'Jarvis',
      // Normalizamos campos que Gemini suele cambiar (plural/singular)
      cuello_de_botella: data.cuello_de_botella || data.cuellos_de_botella || 'Sin anomalías detectadas.',
      reconocimiento: data.reconocimiento || data.reconocimientos || 'Buen trabajo del equipo.',
      sugerencias_mejora: data.sugerencias_mejora || [],
      estado_sistema: data.estado_sistema || data.nota_final || 'Sistema estable.'
    }
  };
}

  runJarvisAudit() {
    this.isScanning = true;

    this.anomaliesDetected = [];
    this.jarvisMessage = '';

    this.analyticsService.getRecentTasks().subscribe({
      next: async (tasks) => {
        await this.analyticsService.getJarvisAnalysis(tasks).subscribe({
          next: (res) => {
            this.isScanning = false;
            try {
              const parsed = JSON.parse(res.jarvis_speech.replace(/```json|```/g, '').trim());
              // Aplicamos la normalización antes de asignar a la vista
              this.jarvisData = this.normalizeJarvisData(parsed);
            } catch (e) {
              console.error("Error de parseo:", e);
            }
          }
        });
      },
      error: (err) => {
        this.isScanning = false;
        console.error("Error obteniendo tareas para Jarvis: ", err);
      }
    })

  }














  generarReporteDinamico() {
    if (!this.promptReporte.trim()) return;

    this.isGeneratingReport = true;
    this.mensajeReporte = '';
    this.reporteDinamicoData = [];
    this.reporteColumnas = [];

    this.analyticsService.generarReporteInteligente(this.promptReporte).subscribe({
      next: (response: any) => {
        this.isGeneratingReport = false;
        const data = response.data || [];

        if (data.length === 0) {
          this.mensajeReporte = "La consulta se entendió correctamente, pero no hay trámites que cumplan con esos criterios.";
          return;
        }

        // Extraemos columnas sin importar el formato
        this.reporteColumnas = Object.keys(data[0]);

        if (response.formatoSalida === 'PANTALLA') {
          this.reporteDinamicoData = data;
        } 
        else if (response.formatoSalida === 'EXCEL') {
          this.mensajeReporte = "¡Tu reporte en Excel ha sido generado exitosamente! Descarga iniciada.";
          this.exportarAExcel(data, 'Reporte_Jarvis.csv');
        } 
        else if (response.formatoSalida === 'WORD') {
          this.mensajeReporte = "¡Tu reporte en Word ha sido generado exitosamente! Descarga iniciada.";
          this.exportarAWord(data, 'Reporte_Jarvis.doc');
        }
      },
      error: (err) => {
        this.isGeneratingReport = false;
        this.mensajeReporte = "Hubo un error al procesar tu solicitud con el motor NLP.";
        console.error("Error NLP:", err);
      }
    });
  }

  // --- MÉTODOS DE EXPORTACIÓN FRONTAL ---

  private exportarAExcel(data: any[], filename: string) {
    const replacer = (key: string, value: any) => value === null ? '' : value;
    const header = Object.keys(data[0]);
    const csv = data.map(row => 
      header.map(fieldName => JSON.stringify(row[fieldName], replacer)).join(',')
    );
    csv.unshift(header.join(','));
    const csvArray = csv.join('\r\n');

    const blob = new Blob([new Uint8Array([0xEF, 0xBB, 0xBF]), csvArray], { type: 'text/csv;charset=utf-8;' });
    this.descargarArchivo(blob, filename);
  }

  private exportarAWord(data: any[], filename: string) {
    const header = Object.keys(data[0]);
    let tableHtml = '<table border="1" style="border-collapse: collapse; width: 100%; font-family: Arial, sans-serif;"><thead><tr>';
    
    // Cabeceras
    header.forEach(col => {
      tableHtml += `<th style="background-color: #f2f2f2; padding: 8px;">${col}</th>`;
    });
    tableHtml += '</tr></thead><tbody>';

    // Filas
    data.forEach(row => {
      tableHtml += '<tr>';
      header.forEach(col => {
        tableHtml += `<td style="padding: 8px;">${row[col] || '-'}</td>`;
      });
      tableHtml += '</tr>';
    });
    tableHtml += '</tbody></table>';

    const html = `
      <html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' xmlns='http://www.w3.org/TR/REC-html40'>
      <head><meta charset='utf-8'><title>Reporte Jarvis</title></head>
      <body>
        <h2 style="font-family: Arial, sans-serif;">Reporte Analítico - Jarvis</h2>
        ${tableHtml}
      </body>
      </html>
    `;

    const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
    this.descargarArchivo(blob, filename);
  }

  private descargarArchivo(blob: Blob, filename: string) {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    window.URL.revokeObjectURL(url);
  }
}