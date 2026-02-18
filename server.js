const express = require("express");
const morgan = require("morgan");
const fs = require("fs").promises;
const path = require("path");
const bodyParser = require("body-parser");

const app = express();
const PORT = 3000;
// const HOST = "10.42.0.1";

// const PORT = 7709;

// Middleware для обработки JSON в теле запроса
app.use(bodyParser.json());
app.use(morgan("tiny"));

const DATA_DIR = path.join(__dirname, "shift_data");
const SHIFT_FILE_EXT = ".json";

async function ensureDataDir() {
    try {
        await fs.mkdir(DATA_DIR, { recursive: true });
    } catch (err) {
        console.error("Error creating data directory:", err);
    }
}

function getShiftFilePath(shift_id) {
    return path.join(DATA_DIR, `${shift_id}${SHIFT_FILE_EXT}`);
}

// Функция для чтения всех смен из файлов
async function getAllShifts() {
    try {
        const files = await fs.readdir(DATA_DIR);
        const shifts = {};

        for (const file of files) {
            if (file.endsWith(SHIFT_FILE_EXT)) {
                const shiftId = file.replace(SHIFT_FILE_EXT, "");
                const filePath = path.join(DATA_DIR, file);
                const fileData = await fs.readFile(filePath, "utf8");
                shifts[shiftId] = JSON.parse(fileData);
            }
        }

        return shifts;
    } catch (err) {
        console.error("Error reading shifts:", err);
        return {};
    }
}
const getShift = async (shift_id) => {
    try {
        const filePath = path.join(DATA_DIR, `${shift_id}${SHIFT_FILE_EXT}`);
        const fileData = await fs.readFile(filePath, "utf8");
        return JSON.parse(fileData);
    } catch (err) {
        if (err.code === "ENOENT") {
            return null;
        }
        console.error(`Error reading shift ${shift_id}:`, err);
        throw err;
    }
};
// Начало смены
app.post("/api/v1/shift/start", async (req, res) => {
    console.log("start shift");
    console.log(req.body);
    const { project_id, building_id, shift_id } = req.body;

    if (!project_id || !building_id || !shift_id) {
        return res.status(400).json({ error: "Missing required fields" });
    }

    try {
        await ensureDataDir();
        const filePath = getShiftFilePath(shift_id);
        const allShifts = await getAllShifts();

        // Если смена уже существует
        if (allShifts[shift_id]) {
            console.log(`Shift ${shift_id} already exists`);
            return res.status(200).json({
                [shift_id]: allShifts[shift_id],
            });
        }

        // Создаем новую смену
        const newShiftData = {
            status: "open",
            count: 0,
            data: [],
        };

        await fs.writeFile(filePath, JSON.stringify(newShiftData, null, 2));
        console.log(`Shift ${shift_id} created successfully`);
        console.log(newShiftData);
        return res.status(201).json({
            [shift_id]: newShiftData,
        });
    } catch (err) {
        console.error("Error processing shift start:", err);
        return res.status(500).json({ error: "Internal server error" });
    }
});
// диагностика системы
app.get("/api/v1/system/status", async (req, res) => {
    return res.status(201).json({
        status: "ok",
        devices: {
            camera: "ok",
            imu: "ok",
            barometer: "ok",
            termo: "error",
        },
        error_message: "Какая-то ошибка с от устройства",
    });
});
// Получение локации
app.get("/api/v1/location/get/:shift_id", async (req, res) => {
    const shift_id = req.params.shift_id; // Получаем shift_id из URL
    if (!shift_id) {
        return res.status(400).json({ error: "Shift ID is required" });
    }
    // return res.status(200).json({
    //     status: "ok",
    //     shift_id,
    //     x: 159.0707,
    //     y: 69.5756,
    //     z: 0,
    // });
    // return res.status(200).json({
    //     status: "ok",
    //     shift_id,
    //     x: 50.1483,
    //     y: 21.2296,
    //     z: 0,
    // });
    return res.status(200).json({
        status: "ok",
        shift_id,
        x: 9.2973,
        y: -24.029,
        z: 0,
    });
});
app.post("/api/v1/location/set/:shift_id", async (req, res) => {
    try {
        const { shift_id } = req.params;
        const { x, y, z } = req.body;

        console.log(`Received location update for shift: ${shift_id}`);

        // Validate required parameters
        if (!shift_id) {
            return res.status(400).json({ error: "Shift ID is required" });
        }

        // Validate coordinate types
        const coordinateErrors = [];
        if (typeof x !== "number") coordinateErrors.push("x must be a number");
        if (typeof y !== "number") coordinateErrors.push("y must be a number");
        if (typeof z !== "number") coordinateErrors.push("z must be a number");

        if (coordinateErrors.length > 0) {
            return res.status(400).json({
                error: "Invalid coordinates",
                details: coordinateErrors,
            });
        }

        // Mock response - in a real app, you would process the data here
        return res.status(200).json({
            status: "success",
            message: "Location updated successfully",
            coordinates: {
                x: 0,
                y: 0,
                z: 0,
            },
        });
    } catch (error) {
        console.error("Error processing location update:", error);
        return res.status(500).json({
            error: "Internal server error",
            message: error.message,
        });
    }
});

app.post("/api/v1/inspection/collect/:shift_id", async (req, res) => {
    const { floor_id, compartment_id, camera_point_id } = req.body;
    const shift_id = req.params.shift_id;

    console.log("shift_id", shift_id);
    console.log("req.body", req.body);

    // Проверка обязательных полей
    if (!shift_id) {
        console.error("Shift ID is required");
        return res.status(400).json({ error: "Shift ID is required" });
    }
    if (!floor_id || !compartment_id || !camera_point_id) {
        console.error("Missing required fields in body");
        return res
            .status(400)
            .json({ error: "Missing required fields in body" });
    }

    try {
        await ensureDataDir();
        const filePath = getShiftFilePath(shift_id);
        const shift = await getShift(shift_id);

        // ✅ Новая проверка: если смена не найдена — вернуть ошибку
        if (!shift) {
            console.error(`Shift with id ${shift_id} not found`);
            return res
                .status(404)
                .json({ error: `Shift with id ${shift_id} not found` });
        }

        // Обновляем данные смены
        const newShiftData = {
            ...shift,
            count: shift.count + 1,
            data: [
                ...shift.data,
                {
                    floor_id,
                    compartment_id,
                    camera_point_id,
                },
            ],
        };

        await fs.writeFile(filePath, JSON.stringify(newShiftData, null, 2));

        return res.status(201).json({ status: "ok" });
    } catch (err) {
        console.error("Error processing inspection collect:", err);
        return res.status(500).json({ error: "Internal server error" });
    }
});

app.post(" /api/v1/location/set/:shift_id", (req, res) => {
    console.log("point", req.body);
    return res.status(200).json({ status: "ok" });
});
app.post(" /api/v1/location/get/:shift_id", (req, res) => {
    console.log("point", req.body);
    return res.status(200).json({
        status: "ok",
        x: 12.34,
        y: 56.78,
        z: 9.1,
    });
});

// Запуск сервера
// запуск
app.listen(PORT, (err) => {
    if (err) {
        console.error("Failed to start server:", err);
        process.exit(1);
    }
    console.log(`Test server running on http://localhost:${PORT}`);
});
