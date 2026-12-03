-- Vistas de apoyo. Se pueden consultar a mano desde el Database tool de PyCharm
-- (data/processed/madre_coraje.duckdb) para verificar cualquier cifra del informe.

CREATE OR REPLACE VIEW analisis.visitas_por_contenedor AS
SELECT
    h.id,
    c.tipo,
    c.barrio,
    c.ubicacion,
    c.sector_actual,
    COUNT(*)                                             AS visitas,
    SUM(h.kg_recogidos)                                  AS kg_total,
    AVG(h.kg_recogidos)                                  AS kg_medio,
    SUM(CASE WHEN h.kg_recogidos IS NULL THEN 1 ELSE 0 END) AS visitas_sin_peso,
    SUM(CASE WHEN h.estado_observado = 'desbordado' THEN 1 ELSE 0 END) AS desbordes,
    SUM(CASE WHEN h.estado_observado = 'casi vacío' THEN 1 ELSE 0 END) AS casi_vacios
FROM raw.historico_recogidas h
JOIN raw.contenedores c USING (id)
GROUP BY ALL;

CREATE OR REPLACE VIEW analisis.ultima_lectura AS
SELECT id, tipo, fecha_hora, nivel_pct
FROM sensores.lecturas
QUALIFY ROW_NUMBER() OVER (PARTITION BY id ORDER BY fecha_hora DESC) = 1;
