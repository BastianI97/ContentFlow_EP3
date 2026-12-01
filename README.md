# ContentFlow - Plataforma de Analítica de Interacciones

## 1. Descripción del proyecto

Proyecto desarrollado para la Evaluación Parcial 3 de la asignatura
Bases de Datos No Relacionales (BDY0101) de Duoc UC.

Su objetivo es implementar un proceso de extracción, transformación,
carga y visualización de datos que permita analizar el comportamiento
de los usuarios, las interacciones con publicaciones y el cumplimiento
de objetivos de campañas digitales.

## 2. Tecnologías utilizadas

- MongoDB Atlas: almacenamiento de datos en la nube.
- Apache NiFi 1.28.1: extracción y limpieza de datos.
- Docker y Docker Compose: despliegue de Apache NiFi.
- Mongosh: ejecución de consultas y pipelines de agregación.
- JavaScript: automatización de transformaciones.
- MongoDB Atlas Charts: visualización de indicadores.
- Git y GitHub: control de versiones y documentación.

## 3. Arquitectura de la solución

```text
Archivos JSON
      |
      v
MongoDB Atlas (contentflow)
      |
      v
Apache NiFi
GetMongo -> QueryRecord -> PutMongoRecord
      |
      v
Colección reacciones_limpias
      |
      v
Script actualizar.js
      |
      v
MongoDB Atlas (contentflow_analitica)
      |
      v
MongoDB Atlas Charts
```

## 4. Estructura del repositorio

```text
ContentFlow_EP3/
- datos/
- evidencias/
- actualizar.js
- docker-compose.yml
- flujo_nifi.json
- .gitignore
- README.md
```

## 5. Configuración y ejecución

### Requisitos previos

- Docker Desktop.
- Cuenta de MongoDB Atlas.
- Cluster MongoDB operativo.
- Usuario con permisos de lectura y escritura en las bases
  contentflow y contentflow_analitica.
- Dirección IP autorizada en MongoDB Atlas.

### 5.1. Configurar Apache NiFi

Crear un archivo .env en la raíz del proyecto:

```env
NIFI_PASSWORD=TU_PASSWORD_SEGURO
```

Iniciar el contenedor:

```bash
docker compose up -d
```

Acceder a Apache NiFi mediante:

https://localhost:8443/nifi

Usuario: admin.

La contraseña corresponde a la variable definida en el archivo .env.

### 5.2. Cargar los datos originales

Ejecutar desde Git Bash:

```bash
MSYS_NO_PATHCONV=1 docker run --rm -it \
  -v "$(pwd -W)/datos:/datos" \
  mongo:8.0 mongosh \
  "mongodb+srv://TU_CLUSTER.mongodb.net/" \
  --username TU_USUARIO \
  --file /datos/cargar.js
```

El conjunto de datos inicial contiene:

| Colección | Documentos |
| usuarios | 300 |
| publicaciones | 600 |
| reacciones | 4840 |
| comentarios | 1600 |
| campanas | 12 |
| Total | 7352 |

### 5.3. Ejecutar el flujo de Apache NiFi

Importar el archivo flujo_nifi.json y configurar las conexiones
a MongoDB Atlas utilizando credenciales propias.

El flujo está compuesto por tres procesadores:

1. GetMongo: extracción de las reacciones originales.
2. QueryRecord: eliminación de registros duplicados.
3. PutMongoRecord: almacenamiento de las reacciones limpias.

La consulta utilizada para eliminar duplicados es:

```sql
SELECT DISTINCT
    usuario_id,
    publicacion_id,
    tipo_reaccion,
    fecha
FROM FLOWFILE
```

Antes de repetir el flujo, vaciar la colección reacciones_limpias
para evitar la acumulación de registros.

### 5.4. Ejecutar las transformaciones analíticas

```bash
MSYS_NO_PATHCONV=1 docker run --rm -it \
  -v "$(pwd -W):/proyecto" \
  mongo:8.0 mongosh \
  "mongodb+srv://TU_CLUSTER.mongodb.net/" \
  --username TU_USUARIO \
  --file /proyecto/actualizar.js
```

El script genera tres colecciones analíticas:

| Colección | Documentos |
| interacciones_publicacion | 600 |
| actividad_usuario | 300 |
| cumplimiento_campanas | 12 |

Se utilizan pipelines de agregación y la etapa $out para
reemplazar los resultados en cada ejecución.

Debido a los problemas observados al ejecutar $out entre bases
de datos diferentes, se implementó una preparación de datos
temporales dentro de contentflow_analitica.

## 6. Transformaciones y calidad de datos

| Transformación | Resultado |
| Eliminación de reacciones duplicadas | 40 registros eliminados |
| Exclusión de comentarios vacíos | 33 registros excluidos |
| Normalización de países | 6 países estandarizados |
| Conversión de fechas | Fechas en formato BSON Date |
| Integración de colecciones | Consultas mediante $lookup |
| Cálculo de métricas | Interacciones, segmentos y cumplimiento |

## 7. Dashboard de visualización

El dashboard fue desarrollado mediante MongoDB Atlas Charts,
utilizando las colecciones analíticas como fuentes de datos.

### Indicadores clave de rendimiento (KPI)

Resultados obtenidos antes de la prueba de actualización:

| Indicador | Resultado | Meta | Estado |
| Interacciones por publicación | 10,61 | >= 10 | Cumple |
| Usuarios activos | 86,33% | >= 90% | No cumple |
| Campañas cumplidas | 16,67% | >= 50% | No cumple |
| Usuarios de alta actividad | 14,33% | >= 10% | Cumple |

### Visualizaciones

- Interacciones promedio por categoría.
- Interacciones promedio por hora.
- Top 10 usuarios más activos.
- Usuarios por país y segmento.
- Cumplimiento de campañas.

Se incorporó un filtro de categoría y la actualización automática
disponible en Atlas Charts.

## 8. Prueba de actualización de datos

Para comprobar la capacidad de actualización del proceso ETL,
se incorporaron 20 nuevas reacciones a la colección original.

Posteriormente, se ejecutó nuevamente el flujo de Apache NiFi
y el script actualizar.js.

| Indicador | Antes | Después |
|---|---:|---:|
| Reacciones originales | 4840 | 4860 |
| Reacciones limpias | 4800 | 4820 |
| Interacciones totales | 6367 | 6387 |
| Interacciones por publicación | 10,6117 | 10,645 |

La prueba permitió comprobar que los nuevos registros fueron
incorporados correctamente sin duplicar los resultados analíticos.

El plan gratuito de Atlas Charts presenta restricciones en la
frecuencia de actualización. Por este motivo, el resultado
actualizado se verificó mediante la vista previa del gráfico.

## 9. Seguridad

Las contraseñas y credenciales reales no se incluyen en el
repositorio.

El archivo .env y los respaldos de evaluaciones anteriores
se excluyen mediante .gitignore.

Cada usuario debe configurar sus propias credenciales antes
de ejecutar el proyecto.

## 10. Evidencias

La carpeta evidencias contiene las capturas correspondientes
a la carga de datos, configuración de Apache NiFi, transformaciones,
visualizaciones, indicadores y prueba de actualización.

## 11. Conclusión

La solución implementada permite transformar datos originales
en información analítica útil para la toma de decisiones,
mejorando la calidad de los registros y facilitando la
actualización de indicadores mediante un proceso ETL reproducible.