# Servicio de vídeos (Vercel)

Proyecto de Vercel con raíz en esta carpeta, conectado al almacén Blob «abs-videos». Al conectar el almacén,
Vercel le pone solo la variable `BLOB_READ_WRITE_TOKEN`, así que el token no se copia a ningún sitio.

- `POST /api/token` · `{ id, pin }` (deportista) o `{ clave }` (entrenador), `mime`, y `bib` opcional (clip de biblioteca).
  Comprueba las credenciales con el Apps Script (`a: 'video', op: 'permiso'`) y devuelve un permiso de subida de un solo
  archivo (15 min, máx. 60 MB, solo vídeo) y la ruta. La app sube el vídeo directo a Vercel con ese permiso.
- `POST /api/borrar` · `{ clave, urls }`: borra vídeos del almacén (solo el entrenador).
