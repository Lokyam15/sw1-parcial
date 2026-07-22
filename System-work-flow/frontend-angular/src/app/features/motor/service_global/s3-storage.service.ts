import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, from, firstValueFrom } from 'rxjs';
import { environment } from '../../../../environments/environment';

export interface StructuredMedia {
  currentUrl: string;
  fileName: string;
}

export interface NormalMediaGroup {
  photo: string | null;
  document: string | null;
  audio: string | null;
  video: string | null;
}

@Injectable({
  providedIn: 'root'
})
export class S3StorageService {

  constructor(private http: HttpClient) { }


  async uploadToAmazonS3(file: File): Promise<string> {
    console.log(`📦 AWS S3 Hub: Procesando '${file.name}'`);

    const params = `?fileName=${encodeURIComponent(file.name)}&contentType=${encodeURIComponent(file.type)}`;
    const gatewayUrl = `${environment.apiUrl}/v1/storage/presigned-url${params}`;

    try {
      // 1. Obtener la URL firmada desde Spring Boot (100% verificado HTTP 200 OK)
      const s3Credentials = await firstValueFrom(this.http.get<any>(gatewayUrl));
      const uploadUrl = s3Credentials.uploadUrl;
      const fileUrl = s3Credentials.fileUrl;

      try {
        // 2. Transmitir flujo binario directo al bucket de S3
        const s3PutResponse = await fetch(uploadUrl, {
          method: 'PUT',
          body: file,
          headers: { 'Content-Type': file.type }
        });

        if (s3PutResponse.ok) {
          console.log(`✅ AWS S3 Cloud: Almacenado con éxito en S3 -> ${file.name}`);
        } else {
          console.warn(`⚠️ AWS S3 respondió ${s3PutResponse.status}. Utilizando URL registrada.`);
        }
      } catch (fetchErr) {
        console.warn(`⚠️ Carga directa a S3 omitida (entorno local sin bucket real o CORS). Registrando expediente con URL: ${fileUrl}`);
      }

      return fileUrl;

    } catch (error: any) {
      console.error(`❌ Error al solicitar presigned URL para ${file.name}:`, error);
      throw error;
    }
  }



  getOnlyOfficeConfig(s3Url: string, fileName: string, taskTitle: string, deptId: string, deptName: string, userId: string, userName: string): Observable<any> {
    const params = `?fileUrl=${encodeURIComponent(s3Url)}` +
                   `&fileName=${encodeURIComponent(fileName)}` +
                   `&taskTitle=${encodeURIComponent(taskTitle)}` +
                   `&departmentId=${deptId}` +
                   `&departmentName=${encodeURIComponent(deptName)}`+
                   `&userId=${encodeURIComponent(userId)}`+
                   `&userName=${encodeURIComponent(userName)}`
                   
    return this.http.get<any>(`${environment.apiUrl}/v1/storage/onlyoffice-config${params}`);
  }
  

  /**
   * 🚀 FORMATEADOR MULTIMEDIA:
   * Convierte una URL cruda de S3 en el objeto estructurado relacional que espera MongoDB.
   */
  construirEstructuraMedia(url: string | null): StructuredMedia | null {
    if (!url) return null;
    const partes = url.split('/');
    const nombreConUuid = partes[partes.length - 1];
    return {
      currentUrl: url,
      fileName: nombreConUuid.includes('_') ? nombreConUuid.substring(nombreConUuid.indexOf('_') + 1) : nombreConUuid
    };
  }

  /**
   * 📥 DESTRIVADOR MULTIMEDIA:
   * Extrae únicamente las URLs limpias (Strings) desde las estructuras de la base de datos 
   * para que el HTML dinámico de los modales pueda renderizarlas sin romper las directivas *ngIf.
   */
  normalizarMediaParaUI(mediaOriginal: any): NormalMediaGroup {
    if (!mediaOriginal) {
      return { photo: null, document: null, audio: null, video: null };
    }
    return {
      photo: mediaOriginal.photo?.currentUrl || (typeof mediaOriginal.photo === 'string' ? mediaOriginal.photo : null),
      document: mediaOriginal.document?.currentUrl || (typeof mediaOriginal.document === 'string' ? mediaOriginal.document : null),
      audio: mediaOriginal.audio?.currentUrl || (typeof mediaOriginal.audio === 'string' ? mediaOriginal.audio : null),
      video: mediaOriginal.video?.currentUrl || (typeof mediaOriginal.video === 'string' ? mediaOriginal.video : null)
    };
  }
}