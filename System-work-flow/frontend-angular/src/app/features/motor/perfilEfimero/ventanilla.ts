import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { AgenteService, ApiResponseAI, PoliticaSimplificada } from './service/agente.service';
import { ApiService } from '../../proccess/policy/services/api.service';
import { DynamicModalComponent, ModalConfig } from '../../../ui/components/modal/dynamic-modal.component';
import Swal from 'sweetalert2';
import { InstanceService } from './service/instance.service';
import { RouterModule } from '@angular/router';
import { environment } from '../../../../environments/environment';
import { S3StorageService } from '../service_global/s3-storage.service';

@Component({
  selector: 'app-ventanilla',
  standalone: true,
  imports: [CommonModule, FormsModule, DynamicModalComponent, RouterModule],
  templateUrl: './ventanilla.html',
})
export class Ventanilla implements OnInit {
  userInput: string = '';
  loading: boolean = false;

  // Lista ligera (id, name, description) para alimentar el prompt del Agente NLP
  politicasParaIA: PoliticaSimplificada[] = [];

  // Variables de control y enlace para tu componente modal dinámico
  isModalOpen: boolean = false;
  modalConfig!: ModalConfig;

  // Estados transaccionales de seguimiento
  politicaIdSeleccionada: string | null = null;
  politicaNombreSeleccionada: string = '';

  constructor(
    private agenteService: AgenteService,
    private policyService: ApiService,
    private instanceService: InstanceService,
    private s3Service: S3StorageService
  ) { }

  ngOnInit(): void {
    this.sincronizarCatalogoBase();
  }

  /**
   * Carga inicial ligera: Trae el catálogo básico de Spring Boot para saber qué enviarle a FastAPI
   */
  private sincronizarCatalogoBase(): void {
    this.policyService.getPoliticasActivos().subscribe({
      next: (politicasBackend: any[]) => {
        this.politicasParaIA = politicasBackend.map(p => ({
          id: p.id || p._id,
          name: p.name,
          description: p.description
        }));
        console.log(' Sincronización base completada con MongoDB:', this.politicasParaIA);
      },
      error: (err) => {
        console.error('Error al precargar el catálogo base desde Java:', err);
        Swal.fire('Error Core', 'No se pudo precargar la lista de políticas desde la base de datos.', 'error');
      }
    });
  }

  /**
   * Envía los requerimientos del cliente a FastAPI junto al catálogo ligero
   */
  consultarVentanillaDigital(): void {
    if (!this.userInput.trim()) return;
    this.loading = true;

    this.agenteService.classifyDynamicIntent(this.userInput, this.politicasParaIA).subscribe({
      next: (response: ApiResponseAI) => {
        this.loading = false;
        if (response.status === 'Success') {
          const decision = response.agent_decision;

          if (decision.id === 'DESCONOCIDO' || decision.policy_name === 'DESCONOCIDO') {
            this.desplegarModalError(decision.justification);
          } else {
            this.politicaIdSeleccionada = decision.id;
            this.politicaNombreSeleccionada = decision.policy_name;
            
            // 🚀 LLAMADA DINÁMICA: Invocamos la función de Spring Boot usando el ID de la IA
            this.desplegarModalDinamicoDesdeBack(decision.id, decision.justification, decision.confidence_score || 0);
          }
        }
      },
      error: (err) => {
        this.loading = false;
        Swal.fire('Error Inference', 'El microservicio en FastAPI no pudo procesar la inferencia.', 'error');
      }
    });
  }

  /**
   * 🔥 SOLUCIÓN DINÁMICA: Consume tu método getPolitica(id) para estructurar los requisitos de MongoDB
   */
  private desplegarModalDinamicoDesdeBack(policyId: string, justification: string, confidence: number): void {
    Swal.showLoading(); // Mostramos un mini loader mientras viaja la petición HTTP a Java

    // Invocamos tu función real que consulta a MongoDB por ID
    this.policyService.getPolitica(policyId).subscribe({
      next: (politicaReal: any) => {
        Swal.close(); // Cerramos el loader al recibir la respuesta

        console.log('Información completa de la política recuperada:', politicaReal);

        const globalReqs = politicaReal.workflow?.globalRequirements;

        // 2. Mapeo seguro de campos dinámicos personalizados (field.id -> name)
        let dynamicFields: any[] = [];
        if (globalReqs && globalReqs.customFields) {
          dynamicFields = globalReqs.customFields.map((field: any) => ({
            name: field.id || field.name, // Asegura compatibilidad con formControlName
            label: field.label,
            type: field.type,
            required: field.required !== undefined ? field.required : true, 
            options: field.options || []
          }));
        }

        // 3. Extracción de Requisitos Multimedia estructurados
        const mediaReqs = {
          photo: globalReqs?.mediaRequirements?.photo || globalReqs?.photo || false,
          document: globalReqs?.mediaRequirements?.document || globalReqs?.document || false,
          audio: globalReqs?.mediaRequirements?.audio || globalReqs?.audio || false,
          video: globalReqs?.mediaRequirements?.video || globalReqs?.video || false
        };

        // 4. Extracción de etiquetas para la UI de S3/Cloudinary
        const mediaLabels = globalReqs?.mediaLabels || {
          photo: 'Fotografía Requerida', 
          document: 'Documento PDF/Word', 
          audio: 'Grabación de Audio', 
          video: 'Grabación de Video'
        };

        // 5. Construcción de descripción enriquecida con metadatos de IA
        const descripcionEnriquecida = `
          ${justification}
        `;

        // 6. Configuramos el modal dinámicamente con los datos FRESCOS homologados
        this.modalConfig = {
          title: 'Iniciar: ' + politicaReal.name,
          description: globalReqs?.description || descripcionEnriquecida,
          showProfileFields: true,     // Activa Nombre, Correo y CI para el Perfil Efímero
          customFields: dynamicFields,
          mediaRequirements: mediaReqs,
          mediaLabels: mediaLabels,

          confidenceScore: confidence,
          justificationAI: justification
        };

        // Guardamos metadatos adicionales para la visualización de la IA en la Ventanilla (opcional)
        this.politicaNombreSeleccionada = politicaReal.name;
        this.isModalOpen = true; // Abrimos tu modal dinámico con los inputs renderizados
      },
      error: (err) => {
        Swal.close();
        console.error('Error al recuperar los requisitos detallados de la política:', err);
        Swal.fire('Error de Datos', 'No se pudieron recuperar los campos y requisitos específicos de esta política.', 'error');
      }
    });
  }


  closeModal() {
    this.isModalOpen = false;
    this.politicaIdSeleccionada = null;
  }

  /**
   * Dispara una alerta de SweetAlert2 cuando el Agente AI determina
   * que la solicitud no coincide con ninguna política activa del core.
   */
  private desplegarModalError(justification: string): void {
    Swal.fire({
      icon: 'error',
      title: 'Solicitud No Admitida',
      background: '#141414',
      color: '#ffffff',
      confirmButtonColor: '#ef4444', // Rojo (Tailwind red-500) para denotar exclusión
      confirmButtonText: 'Entendido',
      html: `
        <div class="text-left space-y-4 text-sm text-slate-300 border-t border-slate-800 pt-4 mt-2">
          <p class="leading-relaxed">
            El Agente de Inteligencia Artificial evaluó el contexto semántico de su requerimiento, pero determinó que <strong class="text-white">no se alinea con ninguna de nuestras políticas operativas activas</strong>.
          </p>
          
          <div class="p-3.5 bg-red-500/5 border border-red-500/10 rounded-xl flex gap-3 items-start shadow-inner">
            <span class="text-lg mt-0.5">🤖</span>
            <div class="space-y-1">
              <span class="text-[10px] font-bold text-red-400 uppercase tracking-wider block">Motivo del Diagnóstico</span>
              <p class="text-xs text-slate-400 leading-relaxed italic">
                "${justification}"
              </p>
            </div>
          </div>
          
          <p class="text-xs text-slate-500 leading-normal">
            💡 <strong class="text-slate-400">¿Qué puede hacer?</strong> Intente reformular su petición siendo más específico o acérquese a las ventanillas de atención presencial de la institución para recibir soporte personalizado.
          </p>
        </div>
      `
    });
  }

  /**
   * Recibe el payload del modal dinámico para dar de alta el trámite en Spring Boot
   */
  async registrarExpedienteEnCore(formData: any){
    console.log('Iniciando subida de archivos a la nube...');


    Swal.fire({
      title: 'Procesando Expediente...',
      text: 'Subiendo requisitos multimedia y registrando Perfil Efímero en la base de datos.',
      background: '#141414',
      color: '#ffffff',
      allowOutsideClick: false,
      didOpen: () => {
        Swal.showLoading();
      }
    });


    const media = formData.payload.globalRequirements.media;
    // Separar los datos para que coincidan con tu StartRequest de Spring Boot


      try {
          // 🚀 1. Preparamos un "paquete" con todas las tareas de subida
          const tareasDeSubida = [];

          if (media.photo) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.photo).then(url => media.photo = url));
          if (media.document) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.document).then(url => media.document = url));
          if (media.audio) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.audio).then(url => media.audio = url));
          if (media.video) tareasDeSubida.push(this.s3Service.uploadToAmazonS3(media.video).then(url => media.video = url));

          if (tareasDeSubida.length > 0) {
              await Promise.all(tareasDeSubida);
          }

          // 🚀 3. LA SIGUIENTE LÍNEA
          // Si el código llegó aquí, es GARANTÍA del 100% de que no hay objetos 'File', todo son URLs
          console.log('¡Todos los archivos se subieron con éxito!');

          formData.payload.globalRequirements.media = {
              photo: this.s3Service.construirEstructuraMedia(media.photo),
              document: this.s3Service.construirEstructuraMedia(media.document),
              audio: this.s3Service.construirEstructuraMedia(media.audio),
              video: this.s3Service.construirEstructuraMedia(media.video)
          };


          const requestPayload = {
              policyId: this.politicaIdSeleccionada,
              name: formData.name,
              email: formData.email,
              documentId: formData.documentId,
              workflow: formData.payload // Enviamos todo en el payload (Spring Boot lo filtra)
          };

          console.log('🚀 PETICIÓN LISTA PARA EL BACKEND:');
          console.log(requestPayload);

          // 4. Enviar a Spring Boot con un JSON normal

          // Llamada al Backend
          this.instanceService.createInstance(requestPayload).subscribe({
              next: (response) => {
                  console.log('✅ Instancia guardada exitosamente:', response);
                  Swal.fire({
                    icon: 'success',
                    title: '¡Trámite Inicializado con Éxito!',
                    background: '#141414',
                    color: '#ffffff',
                    confirmButtonColor: '#10b981', // Acento Emerald-500
                    confirmButtonText: 'Entendido',
                    html: `
                      <div class="text-left space-y-3 text-sm text-slate-300 border-t border-slate-800 pt-4 mt-2">
                        <p>Estimado(a) <strong class="text-white">${formData.name}</strong>, el sistema ha generado su orden bajo enrutamiento cognitivo.</p>
                        <div class="p-3 bg-slate-900/60 border border-slate-800 rounded-xl flex gap-3 items-start">
                          <span class="text-xl">📩</span>
                          <p class="text-xs leading-relaxed">
                            Hemos enviado un mensaje a <strong class="text-emerald-400">${formData.email}</strong> con sus **credenciales de acceso temporal** y el enlace de descarga de nuestra aplicación móvil oficial.
                          </p>
                        </div>
                        <p class="text-xs text-slate-500 italic">
                          * Revise su bandeja de entrada o la carpeta de correo no deseado (Spam) para descargar la app y realizar el seguimiento en tiempo real.
                        </p>
                      </div>
                    `
                  });

                  this.userInput = ''; // Limpiamos la consola del prompt principal
                  this.closeModal();
              },
              error: (err) => {
                  console.error('❌ Error completo:', err);
                  const mensajeBackend = typeof err.error === 'string' ? err.error : JSON.stringify(err.error);
                  alert('El servidor rechazó el trámite:\n' + mensajeBackend);
              }
          });

      } catch (error: any) {
          console.error('❌ Error capturado en subida:', error);
          alert('Hubo un error al subir los archivos:\n' + (error?.message || error));
      }
  }


}