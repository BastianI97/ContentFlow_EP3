
// ContentFlow - Evaluacion Parcial 3
// Generacion de colecciones analiticas


const fuente = db.getSiblingDB("contentflow");
const destino = db.getSiblingDB("contentflow_analitica");
const origen = destino;

const colecciones = [
    "usuarios",
    "publicaciones",
    "reacciones_limpias",
    "comentarios",
    "campanas"
];

print("Preparando datos temporales...");

for (const nombre of colecciones) {
    destino.getCollection(nombre).deleteMany({});

    const documentos = fuente.getCollection(nombre).find({}).toArray();

    if (documentos.length > 0) {
        destino.getCollection(nombre).insertMany(documentos);
    }

    print(nombre + ": " + documentos.length + " documentos copiados");
}


// T2: Identificar comentarios con texto valido
const comentarioValido = {
    $ne: [
        { $trim: { input: { $ifNull: ["$comentario", ""] } } },
        ""
    ]
};

// Funcion para relacionar y contar documentos
function contarRelacion(coleccion, campo, alias, filtro = true) {
    return {
        $lookup: {
            from: coleccion,
            localField: "_id",
            foreignField: campo,
            pipeline: [
                { $match: { $expr: filtro } },
                { $count: "total" }
            ],
            as: alias
        }
    };
}

function total(campo) {
    return {
        $ifNull: [
            { $arrayElemAt: [`$${campo}.total`, 0] },
            0
        ]
    };
}

// 1. INTERACCIONES POR PUBLICACION
print("Procesando interacciones_publicacion...");

origen.publicaciones.aggregate([
    contarRelacion("reacciones_limpias", "publicacion_id", "r"),
    contarRelacion("comentarios", "publicacion_id", "c", comentarioValido),

    {
        $set: {
            fecha_publicacion: { $toDate: "$fecha_publicacion" },
            reacciones: total("r"),
            comentarios: total("c")
        }
    },
    {
        $set: {
            hora: { $hour: "$fecha_publicacion" },
            interacciones: { $add: ["$reacciones", "$comentarios"] }
        }
    },
    {
        $project: {
            _id: 1,
            categoria: 1,
            tipo: 1,
            fecha_publicacion: 1,
            hora: 1,
            reacciones: 1,
            comentarios: 1,
            interacciones: 1
        }
    },
    {
    $out: "interacciones_publicacion"
}
]).toArray();

// 2. ACTIVIDAD POR USUARIO
print("Procesando actividad_usuario...");

origen.usuarios.aggregate([
    contarRelacion("publicaciones", "usuario_id", "p"),
    contarRelacion("reacciones_limpias", "usuario_id", "r"),
    contarRelacion("comentarios", "usuario_id", "c", comentarioValido),

    {
        $set: {
            pais: { $toLower: { $trim: { input: "$pais" } } },
            interacciones: {
                $add: [total("p"), total("r"), total("c")]
            }
        }
    },
    {
        $set: {
            pais: {
                $concat: [
                    { $toUpper: { $substrCP: ["$pais", 0, 1] } },
                    {
                        $substrCP: [
                            "$pais",
                            1,
                            { $subtract: [{ $strLenCP: "$pais" }, 1] }
                        ]
                    }
                ]
            },
            segmento: {
                $switch: {
                    branches: [
                        {
                            case: { $gte: ["$interacciones", 40] },
                            then: "Alto"
                        },
                        {
                            case: { $gte: ["$interacciones", 10] },
                            then: "Medio"
                        },
                        {
                            case: { $gte: ["$interacciones", 1] },
                            then: "Bajo"
                        }
                    ],
                    default: "Inactivo"
                }
            }
        }
    },
    {
        $project: {
            _id: 1,
            nombre: 1,
            pais: 1,
            dispositivo: 1,
            interacciones: 1,
            segmento: 1
        }
    },
    {
    $out: "actividad_usuario"
}
]).toArray();

// 3. CUMPLIMIENTO DE CAMPANAS
print("Procesando cumplimiento_campanas...");

origen.campanas.aggregate([
    {
        $lookup: {
            from: "reacciones_limpias",
            localField: "publicaciones_asociadas",
            foreignField: "publicacion_id",
            pipeline: [{ $count: "total" }],
            as: "r"
        }
    },
    {
        $lookup: {
            from: "comentarios",
            localField: "publicaciones_asociadas",
            foreignField: "publicacion_id",
            pipeline: [
                { $match: { $expr: comentarioValido } },
                { $count: "total" }
            ],
            as: "c"
        }
    },
    {
        $set: {
            reacciones_logradas: total("r"),
            comentarios_logrados: total("c"),
            meta_reacciones: "$metricas_objetivo.reacciones",
            meta_comentarios: "$metricas_objetivo.comentarios"
        }
    },
    {
        $set: {
            cumplimiento_reacciones: {
                $round: [
                    {
                        $multiply: [
                            { $divide: ["$reacciones_logradas", "$meta_reacciones"] },
                            100
                        ]
                    },
                    1
                ]
            },
            cumplimiento_comentarios: {
                $round: [
                    {
                        $multiply: [
                            { $divide: ["$comentarios_logrados", "$meta_comentarios"] },
                            100
                        ]
                    },
                    1
                ]
            }
        }
    },
    {
        $set: {
            estado: {
                $switch: {
                    branches: [
                        {
                            case: {
                                $and: [
                                    { $gte: ["$cumplimiento_reacciones", 100] },
                                    { $gte: ["$cumplimiento_comentarios", 100] }
                                ]
                            },
                            then: "Cumplida"
                        },
                        {
                            case: {
                                $or: [
                                    { $gte: ["$cumplimiento_reacciones", 100] },
                                    { $gte: ["$cumplimiento_comentarios", 100] }
                                ]
                            },
                            then: "Parcial"
                        }
                    ],
                    default: "No cumplida"
                }
            }
        }
    },
    {
        $project: {
            _id: 1,
            nombre: 1,
            reacciones_logradas: 1,
            comentarios_logrados: 1,
            meta_reacciones: 1,
            meta_comentarios: 1,
            cumplimiento_reacciones: 1,
            cumplimiento_comentarios: 1,
            estado: 1
        }
    },
    {
    $out: "cumplimiento_campanas"
}
]).toArray();

// 4. VERIFICACION DE RESULTADOS
print("\n===== RESULTADOS =====");

print("Publicaciones: " +
    destino.interacciones_publicacion.countDocuments({}));

print("Usuarios: " +
    destino.actividad_usuario.countDocuments({}));

print("Campanas: " +
    destino.cumplimiento_campanas.countDocuments({}));

print("Comentarios originales: " +
    origen.comentarios.countDocuments({}));

print("Comentarios validos: " +
    origen.comentarios.countDocuments({ $expr: comentarioValido }));

print("\nPaises normalizados:");
printjson(destino.actividad_usuario.distinct("pais"));

print("\nActualizacion finalizada.");
