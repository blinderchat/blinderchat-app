import Foundation
import Capacitor
import Photos
import UIKit
import AVFoundation
import MobileCoreServices

/// Galería para iPhone. Equivalente a GalleryPlugin.java de Android:
/// - guardarInicio / guardarTrozo / guardarFin: guarda en Fotos una foto o un vídeo
///   ya descifrado que llega por trozos en base64.
/// - abrirGaleria: elige una foto y la devuelve en JPEG (máx. 1280 px de ancho, calidad 70).
/// - elegirVideo: elige o graba un vídeo y lo deja en H.264 de 720p como máximo (MP4, rápido de enviar),
///   avisando del progreso con el evento "progresoVideo".
/// - borrarVideo: borra el vídeo temporal ya enviado.
@objc(GalleryPlugin)
public class GalleryPlugin: CAPPlugin, UIImagePickerControllerDelegate, UINavigationControllerDelegate {

    private var llamadaFoto: CAPPluginCall?
    private var llamadaVideo: CAPPluginCall?
    private var exportacion: AVAssetExportSession?
    private var temporizador: Timer?

    private var cache: URL { FileManager.default.temporaryDirectory }

    private func temporal(_ id: String) -> URL? {
        guard id.range(of: "^[0-9A-Fa-f-]{36}$", options: .regularExpression) != nil else { return nil }
        return cache.appendingPathComponent("guardar-\(id)")
    }

    // MARK: - Canal binario (solo Android)

    @objc func canal(_ call: CAPPluginCall) {
        call.resolve(["binario": false])
    }

    // MARK: - Guardar en Fotos

    @objc func guardarInicio(_ call: CAPPluginCall) {
        let id = UUID().uuidString.lowercased()
        guard let url = temporal(id), FileManager.default.createFile(atPath: url.path, contents: nil) else {
            call.reject("No se pudo preparar el archivo"); return
        }
        call.resolve(["id": id])
    }

    @objc func guardarTrozo(_ call: CAPPluginCall) {
        guard let url = temporal(call.getString("id") ?? "") else { call.reject("Identificador no válido"); return }
        guard let datos = Data(base64Encoded: call.getString("datos") ?? "") else { call.reject("Datos no válidos"); return }
        do {
            let h = try FileHandle(forWritingTo: url)
            h.seekToEndOfFile()
            h.write(datos)
            h.closeFile()
            call.resolve()
        } catch {
            call.reject("No se pudo escribir: \(error.localizedDescription)")
        }
    }

    @objc func guardarFin(_ call: CAPPluginCall) {
        guard let tmp = temporal(call.getString("id") ?? "") else { call.reject("Identificador no válido"); return }
        let mime = call.getString("mime") ?? "image/jpeg"
        let esVideo = mime.hasPrefix("video/")
        let ext = esVideo ? (mime.contains("quicktime") ? "mov" : "mp4")
                          : (mime.contains("png") ? "png" : mime.contains("webp") ? "webp" : mime.contains("heic") ? "heic" : "jpg")
        // Fotos necesita la extensión correcta para reconocer el archivo.
        let archivo = tmp.appendingPathExtension(ext)
        do {
            try? FileManager.default.removeItem(at: archivo)
            try FileManager.default.moveItem(at: tmp, to: archivo)
        } catch {
            call.reject("No se pudo preparar el archivo: \(error.localizedDescription)"); return
        }

        let guardar = {
            PHPhotoLibrary.shared().performChanges({
                let peticion = PHAssetCreationRequest.forAsset()
                peticion.addResource(with: esVideo ? .video : .photo, fileURL: archivo, options: nil)
            }) { ok, error in
                try? FileManager.default.removeItem(at: archivo)
                if ok { call.resolve() } else { call.reject("No se pudo guardar: \(error?.localizedDescription ?? "")") }
            }
        }

        let alResponder: (PHAuthorizationStatus) -> Void = { estado in
            var permitido = estado == .authorized
            if #available(iOS 14, *), estado == .limited { permitido = true }
            if permitido { guardar() } else {
                try? FileManager.default.removeItem(at: archivo)
                call.reject("Sin permiso para guardar en la galería")
            }
        }
        if #available(iOS 14, *) {
            PHPhotoLibrary.requestAuthorization(for: .addOnly, handler: alResponder)
        } else {
            PHPhotoLibrary.requestAuthorization(alResponder)
        }
    }

    // MARK: - Elegir foto

    @objc func abrirGaleria(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            self.llamadaFoto = call
            let picker = UIImagePickerController()
            picker.sourceType = .photoLibrary
            picker.mediaTypes = [kUTTypeImage as String]
            picker.delegate = self
            self.bridge?.viewController?.present(picker, animated: true)
        }
    }

    private func devolverFoto(_ imagen: UIImage, _ call: CAPPluginCall) {
        DispatchQueue.global(qos: .userInitiated).async {
            let maxAncho: CGFloat = 1280
            let original = imagen.size
            let escala = min(1, maxAncho / max(original.width, 1))
            let tam = CGSize(width: floor(original.width * escala), height: floor(original.height * escala))
            let formato = UIGraphicsImageRendererFormat.default()
            formato.scale = 1
            let redimensionada = UIGraphicsImageRenderer(size: tam, format: formato).image { _ in
                imagen.draw(in: CGRect(origin: .zero, size: tam))
            }
            guard let jpeg = redimensionada.jpegData(compressionQuality: 0.7) else {
                call.reject("No se pudo decodificar la imagen"); return
            }
            call.resolve(["base64String": jpeg.base64EncodedString(), "mimeType": "image/jpeg"])
        }
    }

    // MARK: - Elegir o grabar vídeo

    @objc func elegirVideo(_ call: CAPPluginCall) {
        let grabar = call.getBool("grabar") ?? false
        DispatchQueue.main.async {
            if grabar && !UIImagePickerController.isSourceTypeAvailable(.camera) {
                call.reject("La cámara no está disponible"); return
            }
            self.llamadaVideo = call
            let picker = UIImagePickerController()
            picker.sourceType = grabar ? .camera : .photoLibrary
            picker.mediaTypes = [kUTTypeMovie as String]
            picker.videoQuality = .typeHigh
            if !grabar {
                // Sin recomprimir al elegir: lo convertimos nosotros con progreso.
                picker.videoExportPreset = AVAssetExportPresetPassthrough
            }
            picker.delegate = self
            self.bridge?.viewController?.present(picker, animated: true)
        }
    }

    private func prepararVideo(_ origen: URL, _ call: CAPPluginCall) {
        let destino = cache.appendingPathComponent("video-\(UUID().uuidString.lowercased()).mp4")
        let recurso = AVURLAsset(url: origen)
        // 1280x720 nunca agranda: un vídeo más pequeño se queda con su tamaño.
        guard let sesion = AVAssetExportSession(asset: recurso, presetName: AVAssetExportPreset1280x720) else {
            call.reject("No se pudo preparar el vídeo"); return
        }
        sesion.outputURL = destino
        sesion.outputFileType = .mp4
        sesion.shouldOptimizeForNetworkUse = true
        exportacion = sesion

        DispatchQueue.main.async {
            self.temporizador?.invalidate()
            self.temporizador = Timer.scheduledTimer(withTimeInterval: 0.3, repeats: true) { [weak self] _ in
                self?.notifyListeners("progresoVideo", data: ["p": Double(sesion.progress * 100)])
            }
        }

        sesion.exportAsynchronously { [weak self] in
            DispatchQueue.main.async { self?.temporizador?.invalidate(); self?.temporizador = nil }
            self?.exportacion = nil
            if origen.path.hasPrefix(FileManager.default.temporaryDirectory.path) {
                try? FileManager.default.removeItem(at: origen)
            }
            switch sesion.status {
            case .completed:
                let tamano = (try? FileManager.default.attributesOfItem(atPath: destino.path)[.size] as? NSNumber)?.intValue ?? 0
                call.resolve(["ruta": destino.path, "mime": "video/mp4", "tamano": tamano, "comprimido": true])
            case .cancelled:
                call.reject("cancelado")
            default:
                call.reject("No se pudo convertir el vídeo: \(sesion.error?.localizedDescription ?? "")")
            }
        }
    }

    @objc func borrarVideo(_ call: CAPPluginCall) {
        let url = URL(fileURLWithPath: call.getString("ruta") ?? "")
        if url.lastPathComponent.hasPrefix("video-"),
           url.deletingLastPathComponent().standardizedFileURL == cache.standardizedFileURL {
            try? FileManager.default.removeItem(at: url)
        }
        call.resolve()
    }

    // MARK: - UIImagePickerControllerDelegate

    public func imagePickerController(_ picker: UIImagePickerController,
                                      didFinishPickingMediaWithInfo info: [UIImagePickerController.InfoKey: Any]) {
        picker.dismiss(animated: true)
        if let call = llamadaFoto {
            llamadaFoto = nil
            if let imagen = info[.originalImage] as? UIImage {
                devolverFoto(imagen, call)
            } else {
                call.reject("No se seleccionó ninguna imagen")
            }
            return
        }
        if let call = llamadaVideo {
            llamadaVideo = nil
            guard let url = info[.mediaURL] as? URL else { call.reject("No se pudo leer el vídeo"); return }
            // El archivo del selector se borra al cerrarlo: se copia antes de convertir.
            let copia = cache.appendingPathComponent("origen-\(UUID().uuidString.lowercased()).\(url.pathExtension.isEmpty ? "mov" : url.pathExtension)")
            do {
                try FileManager.default.copyItem(at: url, to: copia)
            } catch {
                call.reject("No se pudo leer el vídeo: \(error.localizedDescription)"); return
            }
            prepararVideo(copia, call)
        }
    }

    public func imagePickerControllerDidCancel(_ picker: UIImagePickerController) {
        picker.dismiss(animated: true)
        if let call = llamadaFoto { llamadaFoto = nil; call.reject("No se seleccionó ninguna imagen") }
        if let call = llamadaVideo { llamadaVideo = nil; call.reject("cancelado") }
    }
}
