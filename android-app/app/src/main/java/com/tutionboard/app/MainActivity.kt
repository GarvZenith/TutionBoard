package com.tutionboard.app

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.media.projection.MediaProjectionManager
import android.os.Bundle
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.PermissionRequest
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.webkit.WebViewAssetLoader
import com.google.mlkit.common.model.DownloadConditions
import com.google.mlkit.common.model.RemoteModelManager
import com.google.mlkit.vision.digitalink.DigitalInkRecognition
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModel
import com.google.mlkit.vision.digitalink.DigitalInkRecognitionModelIdentifier
import com.google.mlkit.vision.digitalink.DigitalInkRecognizerOptions
import com.google.mlkit.vision.digitalink.Ink
import org.json.JSONArray
import org.json.JSONObject

class MainActivity : AppCompatActivity() {

    private lateinit var webView: WebView
    private var pendingWebPermissionRequest: PermissionRequest? = null
    private var pendingFileChooserCallback: android.webkit.ValueCallback<Array<android.net.Uri>>? = null

    private var speechRecognizer: SpeechRecognizer? = null
    private var sttActive = false
    private var currentSpeechLang = "hi-IN"

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        pendingWebPermissionRequest?.let { req ->
            val audioGranted = results[Manifest.permission.RECORD_AUDIO] == true ||
                hasPermission(Manifest.permission.RECORD_AUDIO)
            val camGranted = results[Manifest.permission.CAMERA] == true ||
                hasPermission(Manifest.permission.CAMERA)

            val resources = mutableListOf<String>()
            for (r in req.resources) {
                if (r == PermissionRequest.RESOURCE_AUDIO_CAPTURE && audioGranted) {
                    resources.add(r)
                } else if (r == PermissionRequest.RESOURCE_VIDEO_CAPTURE && camGranted) {
                    resources.add(r)
                }
            }
            if (resources.isNotEmpty()) req.grant(resources.toTypedArray()) else req.deny()
            pendingWebPermissionRequest = null
        }
    }

    private val filePickerLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        val cb = pendingFileChooserCallback
        pendingFileChooserCallback = null
        if (cb == null) return@registerForActivityResult
        var uris: Array<android.net.Uri>? = null
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val data = result.data!!
            val clip = data.clipData
            if (clip != null && clip.itemCount > 0) {
                uris = Array(clip.itemCount) { i -> clip.getItemAt(i).uri }
            } else if (data.data != null) {
                uris = arrayOf(data.data!!)
            }
        }
        cb.onReceiveValue(uris)
    }

    private val screenShareLauncher = registerForActivityResult(
        ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK && result.data != null) {
            val svcIntent = Intent(this, ScreenCaptureService::class.java).apply {
                action = ScreenCaptureService.ACTION_START
                putExtra(ScreenCaptureService.EXTRA_RESULT_CODE, result.resultCode)
                putExtra(ScreenCaptureService.EXTRA_DATA, result.data)
            }
            ContextCompat.startForegroundService(this, svcIntent)
        } else {
            evalJs("window.onNativeScreenShareState && window.onNativeScreenShareState(false);")
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this)
        setContentView(webView)

        configureWebView()
        requestInitialMediaPermissions()

        ScreenCaptureService.onStateListener = { active ->
            runOnUiThread {
                evalJs("window.onNativeScreenShareState && window.onNativeScreenShareState($active);")
            }
        }
        ScreenCaptureService.onFrameListener = { dataUrl ->
            runOnUiThread {
                val safe = JSONObject.quote(dataUrl)
                evalJs("window.onNativeScreenFrame && window.onNativeScreenFrame($safe);")
            }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack()
                } else {
                    isEnabled = false
                    onBackPressedDispatcher.onBackPressed()
                }
            }
        })

        webView.loadUrl("https://appassets.androidplatform.net/assets/www/index.html")
    }

    private fun evalJs(script: String) {
        if (::webView.isInitialized) {
            webView.evaluateJavascript(script, null)
        }
    }

    private fun hasPermission(permission: String): Boolean {
        return ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED
    }

    private fun requestInitialMediaPermissions() {
        val missing = mutableListOf<String>()
        if (!hasPermission(Manifest.permission.RECORD_AUDIO)) missing.add(Manifest.permission.RECORD_AUDIO)
        if (!hasPermission(Manifest.permission.CAMERA)) missing.add(Manifest.permission.CAMERA)
        if (missing.isNotEmpty()) {
            permissionLauncher.launch(missing.toTypedArray())
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.mediaPlaybackRequiresUserGesture = false
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_ALWAYS_ALLOW
        settings.useWideViewPort = true
        settings.loadWithOverviewMode = true
        settings.setSupportZoom(false)

        webView.addJavascriptInterface(NativeBridge(this), "NativeBridge")

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(
                view: WebView,
                request: WebResourceRequest
            ): WebResourceResponse? {
                val resp = assetLoader.shouldInterceptRequest(request.url)
                val p = request.url.path ?: ""
                if (resp != null && (p.endsWith(".mjs") || p.endsWith(".js"))) {
                    resp.mimeType = "application/javascript"
                }
                return resp
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: PermissionRequest) {
                runOnUiThread {
                    val needed = mutableListOf<String>()
                    if (request.resources.contains(PermissionRequest.RESOURCE_AUDIO_CAPTURE) &&
                        !hasPermission(Manifest.permission.RECORD_AUDIO)
                    ) {
                        needed.add(Manifest.permission.RECORD_AUDIO)
                    }
                    if (request.resources.contains(PermissionRequest.RESOURCE_VIDEO_CAPTURE) &&
                        !hasPermission(Manifest.permission.CAMERA)
                    ) {
                        needed.add(Manifest.permission.CAMERA)
                    }
                    if (needed.isEmpty()) {
                        request.grant(request.resources)
                    } else {
                        pendingWebPermissionRequest = request
                        permissionLauncher.launch(needed.toTypedArray())
                    }
                }
            }

            override fun onShowFileChooser(
                webView: WebView?,
                filePathCallback: android.webkit.ValueCallback<Array<android.net.Uri>>?,
                fileChooserParams: FileChooserParams?
            ): Boolean {
                pendingFileChooserCallback?.onReceiveValue(null)
                pendingFileChooserCallback = filePathCallback
                return try {
                    val intent = fileChooserParams?.createIntent() ?: Intent(Intent.ACTION_GET_CONTENT).apply {
                        addCategory(Intent.CATEGORY_OPENABLE)
                        type = "*/*"
                    }
                    if (fileChooserParams?.mode == FileChooserParams.MODE_OPEN_MULTIPLE) {
                        intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true)
                    }
                    filePickerLauncher.launch(intent)
                    true
                } catch (_: Throwable) {
                    pendingFileChooserCallback?.onReceiveValue(null)
                    pendingFileChooserCallback = null
                    false
                }
            }
        }
    }

    // ---------- NATIVE SPEECH-TO-TEXT (Hindi / Hinglish / English) ----------
    private fun startSpeechListening(lang: String) {
        runOnUiThread {
            if (!hasPermission(Manifest.permission.RECORD_AUDIO)) {
                requestInitialMediaPermissions()
                evalJs("window.onNativeSpeechError && window.onNativeSpeechError('Mic permission required');")
                return@runOnUiThread
            }
            if (!SpeechRecognizer.isRecognitionAvailable(this)) {
                evalJs("window.onNativeSpeechError && window.onNativeSpeechError('Speech recognizer unavailable on device');")
                return@runOnUiThread
            }
            currentSpeechLang = lang
            sttActive = true
            restartRecognizerInternal()
        }
    }

    private fun restartRecognizerInternal() {
        if (!sttActive) return
        speechRecognizer?.destroy()
        speechRecognizer = SpeechRecognizer.createSpeechRecognizer(this).apply {
            setRecognitionListener(object : RecognitionListener {
                override fun onReadyForSpeech(params: Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB: Float) {}
                override fun onBufferReceived(buffer: ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onEvent(eventType: Int, params: Bundle?) {}

                override fun onPartialResults(partialResults: Bundle?) {
                    val list = partialResults?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = list?.firstOrNull() ?: return
                    val safe = JSONObject.quote(text)
                    evalJs("window.onNativeSpeechResult && window.onNativeSpeechResult($safe, false);")
                }

                override fun onResults(results: Bundle?) {
                    val list = results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                    val text = list?.firstOrNull()
                    if (!text.isNullOrBlank()) {
                        val safe = JSONObject.quote(text)
                        evalJs("window.onNativeSpeechResult && window.onNativeSpeechResult($safe, true);")
                    }
                    if (sttActive) restartRecognizerInternal()
                }

                override fun onError(error: Int) {
                    if (sttActive && (error == SpeechRecognizer.ERROR_NO_MATCH ||
                            error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT ||
                            error == SpeechRecognizer.ERROR_RECOGNIZER_BUSY)
                    ) {
                        webView.postDelayed({ if (sttActive) restartRecognizerInternal() }, 250)
                    } else if (sttActive) {
                        evalJs("window.onNativeSpeechError && window.onNativeSpeechError('Code $error');")
                    }
                }
            })
        }

        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, currentSpeechLang)
            putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
            putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        }
        speechRecognizer?.startListening(intent)
    }

    private fun stopSpeechListening() {
        runOnUiThread {
            sttActive = false
            speechRecognizer?.stopListening()
            speechRecognizer?.destroy()
            speechRecognizer = null
        }
    }

    // ---------- ML KIT DIGITAL INK HANDWRITING RECOGNITION ----------
    private fun recognizeDigitalInk(strokesJson: String, langTag: String) {
        try {
            val id = DigitalInkRecognitionModelIdentifier.fromLanguageTag(langTag)
                ?: DigitalInkRecognitionModelIdentifier.fromLanguageTag("en-US")!!
            val model = DigitalInkRecognitionModel.builder(id).build()
            val remoteModelManager = RemoteModelManager.getInstance()

            val inkBuilder = Ink.builder()
            val arr = JSONArray(strokesJson)
            for (i in 0 until arr.length()) {
                val strokeObj = arr.getJSONObject(i)
                val pts = strokeObj.getJSONArray("points")
                val strokeBuilder = Ink.Stroke.builder()
                for (j in 0 until pts.length()) {
                    val p = pts.getJSONObject(j)
                    strokeBuilder.addPoint(
                        Ink.Point.create(
                            p.getDouble("x").toFloat(),
                            p.getDouble("y").toFloat(),
                            p.getLong("t")
                        )
                    )
                }
                inkBuilder.addStroke(strokeBuilder.build())
            }
            val ink = inkBuilder.build()

            val runRecognize = {
                val recognizer = DigitalInkRecognition.getClient(
                    DigitalInkRecognizerOptions.builder(model).build()
                )
                recognizer.recognize(ink)
                    .addOnSuccessListener { result ->
                        val text = result.candidates.firstOrNull()?.text ?: ""
                        val safe = JSONObject.quote(text)
                        runOnUiThread {
                            evalJs("window.onNativeInkResult && window.onNativeInkResult($safe);")
                        }
                        recognizer.close()
                    }
                    .addOnFailureListener {
                        runOnUiThread {
                            evalJs("window.onNativeInkResult && window.onNativeInkResult('');")
                        }
                        recognizer.close()
                    }
            }

            remoteModelManager.isModelDownloaded(model).addOnSuccessListener { downloaded ->
                if (downloaded) {
                    runRecognize()
                } else {
                    remoteModelManager.download(model, DownloadConditions.Builder().build())
                        .addOnSuccessListener { runRecognize() }
                        .addOnFailureListener {
                            runOnUiThread {
                                evalJs("window.onNativeInkResult && window.onNativeInkResult('');")
                            }
                        }
                }
            }
        } catch (_: Throwable) {
            runOnUiThread {
                evalJs("window.onNativeInkResult && window.onNativeInkResult('');")
            }
        }
    }

    override fun onDestroy() {
        sttActive = false
        speechRecognizer?.destroy()
        ScreenCaptureService.onFrameListener = null
        ScreenCaptureService.onStateListener = null
        webView.destroy()
        super.onDestroy()
    }

    inner class NativeBridge(private val context: Context) {
        private val prefs = context.getSharedPreferences("tutionboard_prefs", Context.MODE_PRIVATE)

        @JavascriptInterface
        fun getServerUrl(): String = prefs.getString("server_url_v2", "https://server-production-deed11e6.up.railway.app")
            ?: "https://server-production-deed11e6.up.railway.app"

        @JavascriptInterface
        fun saveServerUrl(url: String) {
            prefs.edit().putString("server_url_v2", url).apply()
        }

        @JavascriptInterface
        fun startSpeech(lang: String) {
            startSpeechListening(lang.ifBlank { "hi-IN" })
        }

        @JavascriptInterface
        fun stopSpeech() {
            stopSpeechListening()
        }

        @JavascriptInterface
        fun recognizeInk(strokesJson: String, lang: String) {
            recognizeDigitalInk(strokesJson, lang.ifBlank { "en-US" })
        }

        @JavascriptInterface
        fun startScreenShare() {
            runOnUiThread {
                val mgr = getSystemService(Context.MEDIA_PROJECTION_SERVICE) as MediaProjectionManager
                screenShareLauncher.launch(mgr.createScreenCaptureIntent())
            }
        }

        @JavascriptInterface
        fun stopScreenShare() {
            val stopIntent = Intent(this@MainActivity, ScreenCaptureService::class.java).apply {
                action = ScreenCaptureService.ACTION_STOP
            }
            startService(stopIntent)
        }
    }
}
