const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const ExcelJS = require('exceljs');

const BASE_API = 'https://b79yo0rbk0.execute-api.us-east-1.amazonaws.com/prod';

// Años a extraer (por ahora solo 2024 y 2025. Si necesitas más años, habría que interceptar sus IDs igual que antes)
const YEARS_TO_SCRAPE = ['2024', '2025'];

// Mapeo de los IDs internos para Académicos
const SURVEY_IDS = {
    '2024': "25",
    '2025': "65"
};

// Función para transformar la data
function processAndAppendData(json, sede, facultad, year, allData) {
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
    console.log("Iniciando Scraper de ACADÉMICOS (Transversales)");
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
    console.log("   - Ve a la pestaña 'Transversales'.");
    console.log("   - Haz clic en 'Buscar' en cualquier año.");
    console.log("   - Apenas hagas clic, yo atrapo el token y descargo TODO automáticamente.");
    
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
        
        const fetchSurveyData = async (idsCampus, idsFaculty) => {
            const campusParam = encodeURIComponent(`[${idsCampus ? `"${idsCampus}"` : ''}]`);
            const facultyParam = encodeURIComponent(`[${idsFaculty ? `"${idsFaculty}"` : ''}]`);
            const careerParam = encodeURIComponent(`[]`); // Se fuerza a vacío porque en académicos no se usa carrera
            
            // Fíjate que dice "isValidatedData=S", esto garantiza que es información validada.
            const url = `${BASE_API}/get-survey-report-transversal?year=${year}&idInstrument=${idSurvey}&idsCampusAcademics=${campusParam}&idsFacultyAcademics=${facultyParam}&idsCareerAcademics=${careerParam}&isValidatedData=S`;
            
            const res = await context.request.get(url, { headers: { 'Authorization': authToken } });
            return await res.json();
        };
        
        console.log(`-> Obteniendo catálogo de filtros para ${year}...`);
        const filtersUrl = `${BASE_API}/get-filters-by-transversal-by-academic?year=${year}&idSurvey=${idSurvey}`;
        const filtersRes = await context.request.get(filtersUrl, { headers: { 'Authorization': authToken } });
        const filtersJson = await filtersRes.json();
        
        // Extraer Data Global (Sin filtros)
        console.log(`-> Extrayendo datos Globales (${year})...`);
        try {
            const globalJson = await fetchSurveyData('', '');
            processAndAppendData(globalJson, "Global", "Global", year, allData);
        } catch(e) {}
        
        if (!filtersJson || !filtersJson.data) {
            console.log(`⚠️ No se encontraron filtros específicos para ${year}.`);
            continue;
        }
        
        // Agrupar combinaciones únicas (solo Sede y Facultad)
        const combos = filtersJson.data.filter(d => d.idCampusAcademic && d.idCampusAcademic !== "Sin información");
        const uniqueCombos = [];
        const seen = new Set();
        
        for (const c of combos) {
            const key = `${c.idCampusAcademic}_${c.idFacultyAcademic}`;
            if (!seen.has(key)) {
                seen.add(key);
                uniqueCombos.push(c);
            }
        }
        
        console.log(`-> Encontradas ${uniqueCombos.length} combinaciones. Descargando...`);
        for (let i = 0; i < uniqueCombos.length; i++) {
            const combo = uniqueCombos[i];
            process.stdout.write(`[${i+1}/${uniqueCombos.length}] Descargando: ${combo.campus} - ${combo.faculty}... `);
            try {
                const json = await fetchSurveyData(combo.idCampusAcademic, combo.idFacultyAcademic);
                processAndAppendData(json, combo.campus, combo.faculty, year, allData);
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
    const outputJson = path.join(__dirname, 'base_academicos.json');
    fs.writeFileSync(outputJson, JSON.stringify(allData, null, 2));
    
    // Guardar Excel
    const outputExcel = path.join(__dirname, 'base_academicos.xlsx');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet(`Académicos`);
    
    worksheet.columns = [
        { header: 'Año', key: 'Año', width: 10 },
        { header: 'Sede', key: 'Sede', width: 20 },
        { header: 'Facultad', key: 'Facultad', width: 40 },
        { header: 'Pregunta', key: 'Pregunta', width: 60 },
        { header: 'N_Total', key: 'N_Total', width: 10 },
        { header: 'Alternativa', key: 'Alternativa', width: 30 },
        { header: 'Porcentaje', key: 'Porcentaje', width: 15 }
    ];
    worksheet.addRows(allData);
    worksheet.getRow(1).font = { bold: true };
    await workbook.xlsx.writeFile(outputExcel);
    
    console.log(`-> ¡Misión Cumplida! Archivo listo: base_academicos.xlsx`);
})();
