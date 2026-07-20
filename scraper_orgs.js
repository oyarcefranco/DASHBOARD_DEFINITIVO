const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const BASE_API = 'https://b79yo0rbk0.execute-api.us-east-1.amazonaws.com/prod';
const YEARS_TO_SCRAPE = ['2021', '2022', '2023', '2024', '2025'];

// Mapeo exacto de los IDs internos interceptados para "Organizaciones Externas"
const SURVEY_IDS = {
    '2021': "dc1621bc-ddd0-48a7-a20d-24f8d25b4bb5",
    '2022': "e83db6b4-000b-4718-be49-8e71311b99cb",
    '2023': "cbbdea07-b533-421c-87a4-192fc8311a07",
    '2024': "19",
    '2025': "35"
};

// Función para transformar la data
function processAndAppendData(json, sede, facultad, carrera, year, allData) {
    if (!json || !json.data || !Array.isArray(json.data)) return;
    
    json.data.forEach(question => {
        const qTitle = question.title;
        const nTotal = question.globalPeople;
        
        if (question.response && Array.isArray(question.response)) {
            question.response.forEach(ans => {
                allData.push({
                    Año: year,
                    Sede: sede,
                    Facultad: facultad,
                    Carrera: carrera,
                    Pregunta: qTitle,
                    N_Total: nTotal,
                    Alternativa: ans.title.replace(/\n/g, ' '),
                    Porcentaje: ans.count
                });
            });
        }
    });
}

(async () => {
    console.log("==========================================");
    console.log("Iniciando Scraper de ORGANIZACIONES EXTERNAS (2021-2025)");
    console.log("==========================================");
    
    const browser = await chromium.launch({ headless: false });
    const context = await browser.newContext();
    const page = await context.newPage();
    
    let authToken = null;
    
    // Interceptar tráfico para obtener el token
    page.on('request', req => {
        if (req.url().includes('execute-api')) {
            const headers = req.headers();
            if (headers['authorization'] && !authToken) {
                authToken = headers['authorization'];
                console.log("\n🔑 [EXITO] ¡Token de autorización capturado!");
            }
        }
    });
    
    console.log("1. Navegando al portal...");
    await page.goto('https://impactovcm.uss.cl/InternoVcm');
    
    // Autologin silencioso si es posible
    try {
        await page.waitForSelector('input[type="email"]', { timeout: 3000 });
        await page.fill('input[type="email"]', 'foyarcer1@correo.uss.cl');
        await page.click('input[type="submit"]');
        
        await page.waitForSelector('input[type="password"]', { timeout: 3000 });
        await page.fill('input[type="password"]', 'Franco125#');
        await page.waitForTimeout(1000);
        await page.click('input[type="submit"]');
    } catch(e) {}
    try {
        await page.waitForSelector('input[id="idBtn_Back"]', { timeout: 3000 });
        await page.click('input[id="idBtn_Back"]');
    } catch(e) {}
    
    console.log("\n3. IMPORTANTE: El script espera a que le des el pase.");
    console.log("   - Ve a 'Organizaciones Externas'.");
    console.log("   - Haz clic en 'Buscar' en cualquier año.");
    console.log("   - Apenas hagas clic, yo atrapo el token y descargo TODO.");
    
    let waitTime = 0;
    while (!authToken && waitTime < 120) {
        await page.waitForTimeout(1000);
        waitTime++;
        if (waitTime % 5 === 0) process.stdout.write(".");
    }
    console.log("");
    
    if (!authToken) {
        console.error("❌ ERROR: No se capturó el Token.");
        await browser.close();
        return;
    }
    
    const allData = [];
    
    for (const year of YEARS_TO_SCRAPE) {
        console.log(`\n==========================================`);
        console.log(`🚀 DESCARGANDO AÑO ${year}`);
        console.log(`==========================================`);
        
        const idSurvey = SURVEY_IDS[year];
        
        const fetchSurveyData = async (idsCampus, idsFaculty, idsCareers) => {
            const campusParam = encodeURIComponent(`[${idsCampus ? `"${idsCampus}"` : ''}]`);
            const facultyParam = encodeURIComponent(`[${idsFaculty ? `"${idsFaculty}"` : ''}]`);
            const careerParam = encodeURIComponent(`[${idsCareers ? `"${idsCareers}"` : ''}]`);
            
            const url = `${BASE_API}/get-survey-report?year=${year}&idTypeInitiative=4&idInstrument=${idSurvey}&idsCampus=${campusParam}&idsFaculty=${facultyParam}&idsCareers=${careerParam}&idsProjects=[]&onlyValidated=S&idsProgram=[]`;
            
            const res = await context.request.get(url, { headers: { 'Authorization': authToken } });
            return await res.json();
        };
        
        // --- CASO ESPECIAL: 2021 (Solo existe Global, no hay filtros) ---
        if (year === '2021') {
            console.log(`-> 2021 no tiene filtros de carrera/sede. Extrayendo solo Global...`);
            try {
                const globalJson = await fetchSurveyData('', '', '');
                processAndAppendData(globalJson, "Global", "Global", "Global", year, allData);
                console.log("✅ Datos 2021 obtenidos con éxito.");
            } catch(e) {
                console.error("Error en 2021:", e.message);
            }
            continue; // Saltamos a 2022
        }
        
        // --- CASO 2022 A 2025 (Existen filtros por Sede/Facultad/Carrera) ---
        console.log(`-> Obteniendo catálogo de sedes y carreras para ${year}...`);
        const filtersUrl = `${BASE_API}/get-filters-cam-care-facu-of-project?year=${year}&idTypeInitiative=4&idInstrument=${idSurvey}`;
        const filtersRes = await context.request.get(filtersUrl, { headers: { 'Authorization': authToken } });
        const filtersJson = await filtersRes.json();
        
        // Extraer Data Global (Sin filtros)
        console.log(`-> Extrayendo datos Globales (${year})...`);
        try {
            const globalJson = await fetchSurveyData('', '', '');
            processAndAppendData(globalJson, "Global", "Global", "Global", year, allData);
        } catch(e) {}
        
        if (!filtersJson || !filtersJson.data) {
            console.log(`⚠️ No se encontraron filtros específicos para ${year}.`);
            continue;
        }
        
        // Agrupar combinaciones únicas
        const combos = filtersJson.data.filter(d => d.idCampusProject && d.idCampusProject !== "Sin información");
        const uniqueCombos = [];
        const seen = new Set();
        
        for (const c of combos) {
            const key = `${c.idCampusProject}_${c.idFacultyProject}_${c.idCareerProject}`;
            if (!seen.has(key)) {
                seen.add(key);
                uniqueCombos.push(c);
            }
        }
        
        console.log(`-> Encontradas ${uniqueCombos.length} combinaciones (Sede-Carrera). Descargando...`);
        for (let i = 0; i < uniqueCombos.length; i++) {
            const combo = uniqueCombos[i];
            process.stdout.write(`[${i+1}/${uniqueCombos.length}] Descargando: ${combo.campus} - ${combo.career}... `);
            try {
                const json = await fetchSurveyData(combo.idCampusProject, combo.idFacultyProject, combo.idCareerProject);
                processAndAppendData(json, combo.campus, combo.faculty, combo.career, year, allData);
                console.log("OK");
            } catch(e) {
                console.log("ERROR");
            }
            // Pausa de 300ms para evitar ban
            await new Promise(r => setTimeout(r, 300));
        }
    }
    
    console.log("\n==========================================");
    console.log("✅ Extracción FINALIZADA. Generando archivos...");
    
    await browser.close();
    
    // Guardar JSON
    const outputJson = path.join(__dirname, 'base_organizaciones_externas.json');
    fs.writeFileSync(outputJson, JSON.stringify(allData, null, 2));
    
    // Guardar Excel
    const outputExcel = path.join(__dirname, 'base_organizaciones_externas.xlsx');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(`Organizaciones Externas`);
    
    worksheet.columns = [
        { header: 'Año', key: 'Año', width: 10 },
        { header: 'Sede', key: 'Sede', width: 20 },
        { header: 'Facultad', key: 'Facultad', width: 40 },
        { header: 'Carrera', key: 'Carrera', width: 40 },
        { header: 'Pregunta', key: 'Pregunta', width: 60 },
        { header: 'N_Total', key: 'N_Total', width: 10 },
        { header: 'Alternativa', key: 'Alternativa', width: 30 },
        { header: 'Porcentaje', key: 'Porcentaje', width: 15 }
    ];
    worksheet.addRows(allData);
    worksheet.getRow(1).font = { bold: true };
    await workbook.xlsx.writeFile(outputExcel);
    
    console.log(`-> ¡Misión Cumplida! Archivo listo: base_organizaciones_externas.xlsx`);
})();
