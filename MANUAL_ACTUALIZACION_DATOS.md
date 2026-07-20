# Manual de Actualización Anual de Datos (Flujo Power BI)

Este manual documenta el proceso exacto que debes seguir cada año (2026 en adelante) para actualizar tu **Dashboard de Power BI** con las nuevas encuestas, con el mínimo esfuerzo posible.

## FASE 1: Extracción de Datos Nuevos

### 1.1 Encuesta de Estudiantes (Manual)
Dado que la encuesta de estudiantes cambia de formato cada año, debes descargarla manualmente de tu plataforma de encuestas (ej: Qualtrics).
1. Descarga el archivo Excel con las respuestas crudas de los estudiantes.
2. Guárdalo en la carpeta: `DASHBOARD_DEFINITIVO/RV_ BASE ENCUESTA ESTUDIANTES 2021-2025/`.
3. Abre el archivo de código `homologacion_final.py`. 
4. Agrega el nuevo año a los "diccionarios" al inicio del archivo (líneas 90+) e indica en qué número de columna quedó cada pregunta. (Esto es indispensable porque el formato cambia cada año).
5. Si hay preguntas nuevas, agrégalas al archivo `diccionario_preguntas_dashboard.xlsx`.

### 1.2 Encuestas de Académicos y Organizaciones (Automático - AWS)
Para estas dos encuestas, tenemos scrapers que extraen todo automáticamente desde el portal de la USS.
1. Abre tu terminal o consola en la carpeta raíz (`Dashboard encuestas`).
2. Ejecuta el scraper de Académicos:
   ```bash
   node scraper_academics.js
   ```
3. Ejecuta el scraper de Organizaciones Externas:
   ```bash
   node scraper_orgs.js
   ```
*(Asegúrate de ingresar tus credenciales y esperar a que terminen de recorrer todas las combinaciones posibles de sedes y facultades. Esto generará los archivos JSON crudos).*

---

## FASE 2: Preparar Bases para Power BI

Ahora tienes los Excels de estudiantes actualizados y los JSON de los scrapers listos. Para formatear y empaquetar esto para Power BI, **solo debes ejecutar dos scripts**:

1. **Homologación de Estudiantes:** 
   Esto tomará todos los excels de estudiantes y los consolidará.
   Ejecuta en consola (dentro de `DASHBOARD_DEFINITIVO`):
   ```bash
   python homologacion_final.py
   ```
   *(Este proceso tarda unos minutos y generará el archivo base_homologada_final.xlsx).*

2. **Purificación y Formateo para Power BI (El paso mágico):**
   Para no tener que arreglar las tablas a mano en Power BI, evitar duplicaciones con datos "Globales", y calcular promedios ponderados, creamos un script especial.
   Este script realiza 3 tareas críticas:
   - "Aplasta" (Unpivot) la tabla de estudiantes.
   - **Elimina por completo todos los registros donde la Sede o Facultad dice "Global"** para evitar que Power BI cuente al doble las respuestas.
   - Crea una nueva columna matemática llamada `Votos_Reales` en Académicos y Organizaciones, multiplicando `(Porcentaje / 100) * N_Total` para que Power BI pueda hacer sumas correctas.
   
   Ejecuta en consola (dentro de `DASHBOARD_DEFINITIVO`):
   ```bash
   python preparar_bases_powerbi.py
   ```

### Archivos Finales Listos
Si todo salió bien, en tu carpeta `DASHBOARD_DEFINITIVO` verás que se actualizaron estos 3 archivos:
- `base_powerbi_estudiantes.csv`
- `base_powerbi_academicos.xlsx`
- `base_powerbi_orgs.xlsx`

---

## FASE 3: Actualizar Power BI

1. Abre tu archivo de Power BI actual (el archivo `.pbix` que ya tienes diseñado).
2. Como los archivos subyacentes se han sobreescrito con los nuevos datos, **solo debes hacer clic en el botón "Actualizar" (Refresh)** en la pestaña Inicio de Power BI.
3. El motor de Power BI absorberá el nuevo año automáticamente. 

**NUEVAS MEDIDAS DAX PONDERADAS (Para Académicos y Organizaciones):**
Como ahora las bases vienen purificadas y con la columna `Votos_Reales`, debes usar esta fórmula DAX en Power BI para obtener el porcentaje real cuando agrupes por país (Global) o por Sede:

```dax
% Académicos Ponderado = SUM('base_powerbi_academicos'[Votos_Reales]) / SUM('base_powerbi_academicos'[N_Total])
```

```dax
% Org Ponderado = SUM('base_powerbi_orgs'[Votos_Reales]) / SUM('base_powerbi_orgs'[N_Total])
```

¡Con esto aseguras que tus cálculos sean matemáticamente perfectos y has finalizado el ciclo anual!
