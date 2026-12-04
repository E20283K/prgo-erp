from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator

class PositionItem(BaseModel):
    x: float
    y: float
    width: float
    height: float

class MarkItem(BaseModel):
    type: str
    x: float
    y: float
    width: float
    height: float

class ColorItem(BaseModel):
    name: str
    hex: Optional[str] = None

class FlexoPdfRequest(BaseModel):
    docNo: str = "CO-FLEXO"
    orderName: str = "Flexo Order"
    customer: str = "General Client"
    productName: str = "Flexo Printed Label"
    machineName: str = "Flexo Press"
    materialName: str = "Satin"
    webWidth: float
    usablePrintWidth: float
    sideWasteWidth: float = 0
    productWidth: float
    productHeight: float
    orientation: str = "normal"
    gearTeeth: int
    cylinderDiameter: float
    plateThickness: float
    printingLength: float
    filmLength: float
    pitchCircleDiameter: float
    acrossCount: int
    aroundCount: int
    requiredQuantity: int
    overproductionValue: float = 0
    overproductionMode: str = "percent"
    productionTargetQuantity: int
    actualYieldQuantity: int
    repeatCount: int
    materialConsumptionMeters: float
    materialConsumptionSqM: float
    yieldPercent: float
    wasteSqM: float
    colors: List[ColorItem] = Field(default_factory=list)
    positions: List[PositionItem] = Field(default_factory=list)
    marks: List[MarkItem] = Field(default_factory=list)
    qrData: Optional[str] = None
    barcodeData: Optional[str] = None
    saveToS3: bool = False
    s3Key: Optional[str] = None

class TechCardRequest(BaseModel):
    clientName: str = "BIRYUZA GROUP"
    orderNo: str = "1470 ZAKAZ"
    productName: Optional[str] = "KARTON ETIKETKA"
    frontImageUrl: Optional[str] = None
    backImageUrl: Optional[str] = None
    frontImageBase64: Optional[str] = None
    backImageBase64: Optional[str] = None
    shapeType: str = "chamfer"  # "chamfer", "rectangle", "rounded"
    widthMm: float = 50.0
    heightMm: float = 125.0
    cornerCutMm: float = 8.0
    holeDiameterMm: float = 4.0
    hasHole: bool = True
    embellishments: List[str] = Field(default_factory=list)
    paperStock: Optional[str] = None
    finishing: Optional[str] = None
    quantity: Optional[str] = None
class TableExportRequest(BaseModel):
    title: str = "PrintGoo ERP Report"
    subtitle: Optional[str] = None
    headers: List[str]
    rows: List[List[Any]]
    saveToS3: bool = False
    s3Key: Optional[str] = None

class JobTicketOperationItem(BaseModel):
    id: Optional[str] = None
    stepNumber: int = 10
    name: str
    machine: str = "—"
    operator: str = "—"
    duration: float = 0
    qtyCompleted: Optional[str] = None
    status: str = "Queued"
    # The step's plan in its own counting unit (sheets, metres or pieces), for the output report.
    plannedQty: Optional[float] = None
    planUnit: Optional[str] = None
    # Blank rows under the step for the shifts after the first (from its planned hours).
    spareRows: Optional[int] = None

class PalletPassportItemData(BaseModel):
    id: Optional[str] = None
    palletNumber: int
    palletCode: str
    totalPallets: int
    plannedSheets: int

class PalletPassportPdfRequest(BaseModel):
    workOrderNo: str = "WO-00772"
    clientOrderNo: Optional[str] = None
    customer: str = "—"
    product: str = "—"
    department: str = "Offset"
    deadline: Optional[str] = "—"
    paperStock: str = "—"
    pressSheetW: Optional[float] = None
    pressSheetH: Optional[float] = None
    colorsConfig: Optional[str] = "4+0"
    totalQuantity: int = 5000
    pallets: List[PalletPassportItemData] = Field(default_factory=list)
    operations: List[JobTicketOperationItem] = Field(default_factory=list)
    saveToS3: bool = False
    s3Key: Optional[str] = None

class BoxLabelItemData(BaseModel):
    id: Optional[str] = None
    boxNumber: int
    boxCode: str
    model: Optional[str] = None
    sizeCode: Optional[str] = None
    quantity: int = 0
    grossWeightKg: Optional[float] = None
    packerName: Optional[str] = None
    packedAt: Optional[str] = None
    barcode: Optional[str] = None
    notes: Optional[str] = None

    @field_validator("quantity", mode="before")
    @classmethod
    def _coerce_quantity(cls, v):
        # Bo'sh yoki kasr miqdor (masalan, qo'lda yozilgan 12.5) 422 bermasligi uchun butunga keltiriladi
        if v is None or v == "":
            return 0
        try:
            return max(0, int(round(float(v))))
        except (TypeError, ValueError):
            return 0

class BoxLabelsPdfRequest(BaseModel):
    workOrderNo: str = "WO-00351"
    clientOrderNo: Optional[str] = None
    customer: str = "—"
    product: str = "—"
    totalBoxes: int = 1
    # Buyurtma mahsulotining formati (masalan "90×50 mm"): qutida o'lcham kodi bo'lmasa, yorliqda shu ko'rsatiladi
    productSize: Optional[str] = None
    boxes: List[BoxLabelItemData] = Field(default_factory=list)
    saveToS3: bool = False
    s3Key: Optional[str] = None

class ImpositionCellData(BaseModel):
    index: int = 0
    row: int = 0
    col: int = 0
    x: float
    y: float
    itemW: float
    itemH: float
    label: str = ""
    model: Optional[str] = None
    sizeCode: Optional[str] = None
    color: str = "#dbeafe"
    sizeId: str = "empty"
    sideBadge: Optional[str] = "FRONT"
    artworkUrl: Optional[str] = None
    rawArtworkUrl: Optional[str] = None

class ImpositionPageData(BaseModel):
    plateName: str = "Forma 1"
    plateIndex: int = 0
    totalPlates: int = 1
    sideLabel: str = "OLDI"
    requiredSheets: int = 100
    cells: List[ImpositionCellData] = Field(default_factory=list)

class ImpositionPdfRequest(BaseModel):
    docNo: str = "WOOF-26-0001"
    orderName: str = "Client Order"
    pressMachine: str = "Offset Press"
    paperStock: str = "300 g/m²"
    sheetW: float = 500.0
    sheetH: float = 350.0
    prodW: float = 50.0
    prodH: float = 90.0
    bleed: float = 2.0
    gap: float = 4.0
    gripper: float = 10.0
    activeGripperEdge: str = "Bottom"
    gridLeft: float = 10.0
    gridTop: float = 10.0
    cols: int = 1
    rows: int = 1
    itemW: float = 54.0
    itemH: float = 94.0
    shapeType: Optional[str] = "rectangle"
    customShape: Optional[str] = None
    customSvgPath: Optional[str] = None
    parsedSvgPathD: Optional[str] = None
    parsedSvgViewBox: Optional[Dict[str, float]] = None
    cornerType: Optional[str] = None
    holeSize: Optional[float] = None
    holePosition: Optional[str] = None
    holeOffset: Optional[float] = None
    splitCutAxisX: Optional[float] = None
    splitAxisLabel: Optional[str] = None
    outerTrimMarks: List[Dict[str, float]] = Field(default_factory=list)
    pages: List[ImpositionPageData] = Field(default_factory=list)
    saveToS3: bool = False
    s3Key: Optional[str] = None




class SideColorAnalysis(BaseModel):
    hasContent: bool = False
    c: bool = False
    m: bool = False
    y: bool = False
    k: bool = False
    spotColors: List[str] = Field(default_factory=list)
    colorCount: int = 0
    formula: str = "0"


class ArtworkAnalysisRequest(BaseModel):
    url: Optional[str] = None
    dataUrl: Optional[str] = None
    backUrl: Optional[str] = None
    backDataUrl: Optional[str] = None


class ArtworkAnalysisResponse(BaseModel):
    success: bool = True
    front: SideColorAnalysis
    back: Optional[SideColorAnalysis] = None
    hasBackSide: bool = False
    technicalDielines: List[str] = Field(default_factory=list)
    commercialSpotColors: List[str] = Field(default_factory=list)
    detectedFormula: str = "1+0"
    pageCount: int = 1
    widthMm: Optional[float] = None
    heightMm: Optional[float] = None
    bleedMm: Optional[float] = None
    # Full page (MediaBox) size and where widthMm/heightMm came from: "trimbox" | "standard" | "page"
    pageWidthMm: Optional[float] = None
    pageHeightMm: Optional[float] = None
    sizeSource: Optional[str] = None
    notes: Optional[str] = None


class JobTicketMaterialItem(BaseModel):
    name: str
    req: float = 0
    unit: str = "pcs"
    # BOM availability: "In Stock" | "Reserved" | "Low Stock" | "On Order" | "Out of Stock"
    availability: Optional[str] = None


class JobTicketPdfRequest(BaseModel):
    """Work order passport (Ish pasporti): page 1 the order and its spec, page 2 the
    production sheet. Ctrl+P shows the PDF; the Telegram orders group gets page 1 as
    a PNG and the PDF as a reply."""
    docNo: str = "WO-00772"
    orderData: Dict[str, Any] = Field(default_factory=dict)
    operations: List[JobTicketOperationItem] = Field(default_factory=list)
    materials: List[JobTicketMaterialItem] = Field(default_factory=list)
    labels: Dict[str, str] = Field(default_factory=dict)
    # Header logo: "printgoo" (default), "label" or "none"
    logo: Optional[str] = None
    # Note typed in the Telegram send dialog; printed with the order notes on page 1
    customNote: Optional[str] = None
    # "pdf" | "png" (page 1 only) | "both" (JSON with base64 png and pdf)
    format: str = "pdf"
    dpi: int = 200
    saveToS3: bool = False
    s3Key: Optional[str] = None
