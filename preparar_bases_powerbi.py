import pandas as pd
import os

print("=== Preparando bases de datos purificadas para Power BI ===")

# Ruta base
DASH_DIR = os.path.dirname(os.path.abspath(__file__))

# 1. ESTUDIANTES
print("1. Procesando archivo de estudiantes (Unpivot y Limpieza 'Global')...")
try:
    xl = pd.ExcelFile(os.path.join(DASH_DIR, 'base_homologada_final.xlsx'))
    sheets = xl.sheet_names
    if 'Diccionario' in sheets:
        sheets.remove('Diccionario')
        
    df_list = []
    for s in sheets:
        df = xl.parse(s)
        # LIMPIEZA: Eliminar cualquier registro que diga 'Global' en Sede o Facultad
        if 'SEDE' in df.columns:
            df = df[df['SEDE'] != 'Global']
        if 'FACULTAD' in df.columns:
            df = df[df['FACULTAD'] != 'Global']
            
        id_vars = ['Año', 'RUT', 'SEDE', 'FACULTAD', 'CARRERA']
        present_id_vars = [col for col in id_vars if col in df.columns]
        
        # Aplastar la tabla (Unpivot)
        df_melt = df.melt(id_vars=present_id_vars, var_name='Pregunta_ID', value_name='Nota')
        df_melt = df_melt.dropna(subset=['Nota'])
        df_list.append(df_melt)

    final_df = pd.concat(df_list, ignore_index=True)
    final_df.to_csv(os.path.join(DASH_DIR, 'base_powerbi_estudiantes.csv'), index=False, encoding='utf-8-sig')
    print(f" -> OK: Generado base_powerbi_estudiantes.csv con {len(final_df)} filas (Sin datos Globales).")
except Exception as e:
    print(f" -> ERROR al procesar estudiantes: {e}")

# 2. ACADÉMICOS
print("2. Procesando archivo de Académicos (Limpieza 'Global' y Votos Reales)...")
try:
    df_acad = pd.read_excel(os.path.join(DASH_DIR, 'base_academicos.xlsx'))
    # LIMPIEZA
    if 'Sede' in df_acad.columns:
        df_acad = df_acad[df_acad['Sede'] != 'Global']
    if 'Facultad' in df_acad.columns:
        df_acad = df_acad[df_acad['Facultad'] != 'Global']
        
    # Crear columna de Votos Reales matemáticamente correcta para Power BI
    if 'Porcentaje' in df_acad.columns and 'N_Total' in df_acad.columns:
        df_acad['Votos_Reales'] = (df_acad['Porcentaje'] / 100) * df_acad['N_Total']
        
    df_acad.to_excel(os.path.join(DASH_DIR, 'base_powerbi_academicos.xlsx'), index=False)
    print(f" -> OK: Generado base_powerbi_academicos.xlsx con {len(df_acad)} filas (Sin datos Globales).")
except Exception as e:
    print(f" -> ERROR al procesar académicos: {e}")

# 3. ORGANIZACIONES EXTERNAS
print("3. Procesando archivo de Organizaciones (Limpieza 'Global' y Votos Reales)...")
try:
    df_orgs = pd.read_excel(os.path.join(DASH_DIR, 'base_organizaciones_externas.xlsx'))
    # LIMPIEZA
    if 'Sede' in df_orgs.columns:
        df_orgs = df_orgs[df_orgs['Sede'] != 'Global']
    if 'Facultad' in df_orgs.columns:
        df_orgs = df_orgs[df_orgs['Facultad'] != 'Global']
        
    # Crear columna de Votos Reales matemáticamente correcta para Power BI
    if 'Porcentaje' in df_orgs.columns and 'N_Total' in df_orgs.columns:
        df_orgs['Votos_Reales'] = (df_orgs['Porcentaje'] / 100) * df_orgs['N_Total']
        
    df_orgs.to_excel(os.path.join(DASH_DIR, 'base_powerbi_orgs.xlsx'), index=False)
    print(f" -> OK: Generado base_powerbi_orgs.xlsx con {len(df_orgs)} filas (Sin datos Globales).")
except Exception as e:
    print(f" -> ERROR al procesar organizaciones: {e}")

print("=== Proceso Finalizado. Los 3 archivos están purificados y listos para Power BI ===")
