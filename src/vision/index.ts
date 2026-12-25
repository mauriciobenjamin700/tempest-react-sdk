/**
 * `tempest-react-sdk/vision` — browser computer-vision inference with ONNX
 * Runtime Web (classification, detection, segmentation).
 *
 * Vendored from `@mauriciobenjamin700/ort-vision-sdk-web` at upstream
 * `web-v0.14.0-31-g1cd8e9c`, commits not released after 0.14.0 (MIT, same
 * author) so it ships inside this SDK without an extra package install.
 * `onnxruntime-web` stays an optional peer dependency — install it (and ship
 * the matching `.wasm` files) only when you use this subpath.
 *
 * Do not hand-edit — regenerate with `npm run vendor:vision`.
 */

export {
    BoundingBox,
    Mask,
    RGBImage,
    type ClassProbability,
    type ClassificationResult,
    type DetectionResult,
    type SegmentationResult,
} from "./types";

export {
    Boxes,
    ClassificationResults,
    DetectClassifyResults,
    DetectionResults,
    Masks,
    Probs,
    SegmentationResults,
} from "./results";

export {
    COCO_CLASSES,
    type LabelSpec,
    type ResolveLabelsOptions,
    defaultLabels,
    resolveLabels,
} from "./labels";

export {
    FusionError,
    ImageLoadError,
    InferenceError,
    LabelMapError,
    ModelLoadError,
    NoDetectionsError,
    OrtVisionError,
    ProviderNotAvailableError,
} from "./core/exceptions";

export {
    DEFAULT_MODEL_CACHE,
    GRAPH_OPTIMIZATION_KEY,
    type ModelSource,
    type OrtSessionOptions,
    OrtSession,
    QUANTIZATION_KEY,
} from "./core/session";
export {
    type DeclaredDim,
    type DeclaredShape,
    type ResolveInputSizeOptions,
    classificationNumClasses,
    declaredShapesFrom,
    detectionNumClasses,
    resolveInputSize,
    spatialInputSize,
} from "./core/graph";
export {
    DEFAULT_TENSOR_TYPE,
    type Float16ArrayLike,
    asFloat32Array,
    hasFloat16Array,
    tensorTypeFor,
} from "./core/dtypes";
export { modelNames, parseNames, readModelInputTypes, readModelMetadata } from "./core/metadata";
export {
    DEFAULT_PROVIDERS,
    type ProviderSpec,
    detectProviders,
    resolveProviders,
} from "./core/providers";
export { type Speed, SpeedTimer } from "./core/timing";
export { loadOrtRuntime, type OrtRuntime } from "./core/runtime";
export {
    CUSTOM_NORMALIZATION,
    IDENTITY_MEAN,
    IDENTITY_STD,
    IMAGENET_MEAN,
    IMAGENET_STD,
    type Normalization,
    type ResolvedNormalization,
    isUltralyticsClassifier,
    resolveNormalization,
} from "./normalization";

export { type ImageInput, loadImage } from "./io/image";

export {
    FUSION_KIND_DETECT_CLASSIFY,
    FUSION_KIND_DETECT_SEGMENT_CLASSIFY,
    INPUT_IMAGE,
    INPUT_PAD,
    INPUT_SCALE,
    INPUT_SOURCE,
    METADATA_PREFIX,
    OUTPUT_BOXES,
    OUTPUT_CLASSES,
    OUTPUT_MASKS,
    OUTPUT_NUM_DETECTIONS,
    OUTPUT_PROBS,
    OUTPUT_SCORES,
    type CropSource,
    type FusionSpec,
    readFusionSpec,
} from "./fusion";

export {
    type LetterboxResult,
    fromCv2,
    letterbox,
    normalize,
    resize,
    toCHW,
    toCv2,
    toFloat32,
    toFloat32Tensor,
    toTensor,
} from "./preprocess/image";

export {
    type FusedLetterboxResult,
    type FusedResizeResult,
    LetterboxPipeline,
    ResizePipeline,
    letterboxToTensorData,
    resizeToTensorData,
    writePlanarFloat32,
    zeroTensorData,
} from "./preprocess/pipeline";

export { type TopKResult, softmax, topK } from "./postprocess/classification";

export {
    type DecodeYoloAnchorsOptions,
    type DecodeYoloOptions,
    type DecodedAnchors,
    type DecodedDetection,
    batchedNms,
    decodeYolo,
    decodeYoloAnchors,
    nms,
} from "./postprocess/detection";

export {
    type DecodeYoloSegOptions,
    type DecodedSegmentation,
    decodeYoloSeg,
} from "./postprocess/segmentation";

export { VisionTask, requireDetections } from "./tasks/base";
export {
    type ClassifierOptions,
    type ClassifierPredictOptions,
    Classifier,
} from "./tasks/classifier";
export {
    type DetectClassifyOptions,
    type DetectClassifyPredictOptions,
    DetectClassify,
} from "./tasks/detectClassify";
export {
    type DetectorHead,
    type DetectorOptions,
    type DetectorPredictOptions,
    Detector,
} from "./tasks/detector";
export {
    type SegmenterHead,
    type SegmenterOptions,
    type SegmenterPredictOptions,
    Segmenter,
} from "./tasks/segmenter";

export const VERSION: string = "0.14.0";
