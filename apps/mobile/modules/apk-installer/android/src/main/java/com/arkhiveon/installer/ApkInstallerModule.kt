package com.arkhiveon.installer

import android.content.Context
import android.content.Intent
import android.content.pm.PackageInfo
import android.content.pm.PackageManager
import android.content.pm.Signature
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.FileProvider
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

class UpdateFileProvider : FileProvider()

class ApkInstallerModule : Module() {
  private val context: Context
    get() = requireNotNull(appContext.reactContext)

  override fun definition() = ModuleDefinition {
    Name("ArkhiveonApkInstaller")

    Constant("applicationId") { context.packageName }

    AsyncFunction("installedVersion") { versionCode(installedPackage()).toDouble() }

    AsyncFunction("canInstall") { canInstall() }

    AsyncFunction("openInstallSettings") {
      if (Build.VERSION.SDK_INT >= 26) {
        context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES)
          .setData(Uri.fromParts("package", context.packageName, null))
          .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      }
    }

    AsyncFunction("install") { expectedVersion: Double, expectedSha256: String ->
      if (!canInstall()) return@AsyncFunction "permission"
      val apk = File(context.cacheDir, "apk-updates/arkhiveon.apk")
      if (!apk.isFile || !sha256(apk).equals(expectedSha256, ignoreCase = true)) {
        return@AsyncFunction "checksum"
      }
      val installed = installedPackage()
      val candidate = context.packageManager.getPackageArchiveInfo(apk.path, signingFlags())
      if (candidate == null || candidate.packageName != context.packageName ||
        versionCode(candidate).toDouble() != expectedVersion || versionCode(candidate) <= versionCode(installed)) {
        return@AsyncFunction "version"
      }
      val currentSigners = signers(installed)
      if (currentSigners.isEmpty() || currentSigners != signers(candidate)) {
        return@AsyncFunction "signature"
      }
      val uri = FileProvider.getUriForFile(context, "${context.packageName}.apk-updates", apk)
      context.startActivity(Intent(Intent.ACTION_VIEW)
        .setDataAndType(uri, "application/vnd.android.package-archive")
        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK))
      "opened"
    }
  }

  private fun canInstall(): Boolean =
    Build.VERSION.SDK_INT < 26 || context.packageManager.canRequestPackageInstalls()

  private fun installedPackage(): PackageInfo =
    context.packageManager.getPackageInfo(context.packageName, signingFlags())

  @Suppress("DEPRECATION")
  private fun versionCode(info: PackageInfo): Long =
    if (Build.VERSION.SDK_INT >= 28) info.longVersionCode else info.versionCode.toLong()

  @Suppress("DEPRECATION")
  private fun signingFlags(): Int =
    if (Build.VERSION.SDK_INT >= 28) PackageManager.GET_SIGNING_CERTIFICATES else PackageManager.GET_SIGNATURES

  @Suppress("DEPRECATION")
  private fun signers(info: PackageInfo): Set<Signature> =
    (if (Build.VERSION.SDK_INT >= 28) info.signingInfo?.apkContentsSigners else info.signatures)
      ?.toSet().orEmpty()

  private fun sha256(file: File): String {
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().buffered(65536).use { stream ->
      val buffer = ByteArray(65536)
      var count = stream.read(buffer)
      while (count != -1) {
        digest.update(buffer, 0, count)
        count = stream.read(buffer)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it) }
  }
}
