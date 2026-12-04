-- Diagnóstico del sistema actual (ENUNCIADO#que-teneis-que-responder-y-exponer (1)).
-- Réplica en SQL de madre_coraje.diagnosis.fixed_policy.diagnosis_by_waste para cotejar cifras a mano.
-- El año sale de params.yaml → validation_split.diagnosis_year; tests/test_diagnosis.py falla si divergen.

CREATE OR REPLACE VIEW analisis.diagnostico_2025 AS
WITH visitas AS (
    SELECT
        h.*,
        c.capacidad_kg,
        -- S-08: peso ausente = media de su residuo y estado observado en el año
        COALESCE(
            h.kg_recogidos,
            AVG(h.kg_recogidos) OVER (PARTITION BY h.tipo, h.estado_observado)
        ) AS kg_estimado
    FROM raw.historico_recogidas h
    JOIN raw.contenedores c USING (id)
    WHERE year(h.fecha) = 2025
)
SELECT
    tipo,
    COUNT(*)                                                         AS visitas,
    COUNT(DISTINCT id)                                               AS contenedores,
    COUNT(DISTINCT fecha)                                            AS dias_ruta,
    COUNT(*) - COUNT(kg_recogidos)                                   AS visitas_sin_peso,
    SUM(kg_recogidos)                                                AS kg_registrados,
    SUM(kg_estimado)                                                 AS kg_estimados,
    SUM(CASE WHEN estado_observado = 'casi vacío' THEN 1 ELSE 0 END) AS casi_vacios,
    SUM(CASE WHEN estado_observado = 'desbordado' THEN 1 ELSE 0 END) AS desbordes,
    AVG(CASE WHEN estado_observado = 'casi vacío' THEN 1.0 ELSE 0.0 END) AS pct_casi_vacios,
    AVG(CASE WHEN estado_observado = 'desbordado' THEN 1.0 ELSE 0.0 END) AS pct_desbordes,
    AVG(kg_estimado / capacidad_kg)                                  AS llenado_medio_visita
FROM visitas
GROUP BY tipo
ORDER BY tipo;
