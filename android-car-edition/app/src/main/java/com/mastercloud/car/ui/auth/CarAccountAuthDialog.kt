package com.mastercloud.car.ui.auth

import android.app.Dialog
import android.content.Intent
import android.net.Uri
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.view.inputmethod.EditorInfo
import android.widget.Toast
import androidx.lifecycle.lifecycleScope
import com.mastercloud.car.MainActivity
import com.mastercloud.car.R
import com.mastercloud.car.core.api.ApiResult
import com.mastercloud.car.databinding.DialogCarAccountAuthBinding
import kotlinx.coroutines.launch

/**
 * Landscape-first automotive login modal providing 1-tap Google OAuth PKCE,
 * direct email/password authentication, account switching, and instant offline bypass.
 */
object CarAccountAuthDialog {

    fun show(activity: MainActivity, isStartupPrompt: Boolean = false, onAuthenticated: (() -> Unit)? = null) {
        if (activity.isFinishing || activity.isDestroyed) return

        val app = activity.app
        val dialog = Dialog(activity, R.style.Theme_MasterCloudCar)
        val b = DialogCarAccountAuthBinding.inflate(LayoutInflater.from(activity))
        dialog.setContentView(b.root)
        dialog.window?.apply {
            setLayout((activity.resources.displayMetrics.widthPixels * 0.90).toInt(), WindowManager.LayoutParams.WRAP_CONTENT)
            setBackgroundDrawableResource(android.R.color.transparent)
        }

        val currentSess = app.supabaseClient.session.value
        if (currentSess != null) {
            b.cardSignedInInfo.visibility = View.VISIBLE
            b.layoutLoginColumns.visibility = View.GONE
            b.txtSignedInName.text = currentSess.displayName
            b.txtSignedInEmail.text = "${currentSess.email} · Active Encrypted Session"
            b.txtAccountDialogSubtitle.text = "Signed in to MASTER CLOUD. Your cloud storage, playback sync & AI are ready."
        } else {
            b.cardSignedInInfo.visibility = View.GONE
            b.layoutLoginColumns.visibility = View.VISIBLE
            if (isStartupPrompt) {
                b.txtAccountDialogSubtitle.text = "Welcome! Sign in with your Master Cloud account to unlock your 1 TB+ / 10 TB Cloud Vault, or continue offline."
            }
        }

        b.btnAuthSkipOffline.setOnClickListener {
            dialog.dismiss()
        }

        b.btnAuthOpenDrive.setOnClickListener {
            dialog.dismiss()
            activity.navigateTo(MainActivity.TAB_DRIVE)
        }

        b.btnAuthModalSignOut.setOnClickListener {
            activity.lifecycleScope.launch {
                app.supabaseClient.signOut()
                app.turboEngine.clearCloudSnapshots()
                Toast.makeText(activity, "Signed out.", Toast.LENGTH_SHORT).show()
                dialog.dismiss()
            }
        }

        b.btnModalGoogleSignIn.setOnClickListener {
            if (app.settingsStore.current.offlineMode) {
                b.txtModalAuthError.visibility = View.VISIBLE
                b.txtModalAuthError.text = "Offline Mode is enabled. Disable Offline Mode in Control Center first."
                return@setOnClickListener
            }
            val url = app.supabaseClient.buildGoogleOAuthAuthorizeUrl()
            if (url == null) {
                b.txtModalAuthError.visibility = View.VISIBLE
                b.txtModalAuthError.text = "Supabase backend URL not configured."
                return@setOnClickListener
            }
            runCatching {
                activity.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url)))
                Toast.makeText(activity, "Complete Google Sign-In in browser to return to Car Edition.", Toast.LENGTH_LONG).show()
                dialog.dismiss()
            }.onFailure { err ->
                b.txtModalAuthError.visibility = View.VISIBLE
                b.txtModalAuthError.text = "No browser found for Google OAuth (${err.message}). Use Email & Password on the right."
            }
        }

        fun submitEmailLogin() {
            val email = b.edtModalEmail.text.toString().trim()
            val pwd = b.edtModalPassword.text.toString()
            if (email.isBlank() || pwd.isBlank()) {
                b.txtModalAuthError.visibility = View.VISIBLE
                b.txtModalAuthError.text = "Enter your Master Cloud email address and password."
                return
            }
            b.txtModalAuthError.visibility = View.GONE
            b.btnModalEmailSignIn.isEnabled = false
            b.btnModalEmailSignIn.text = "Signing in..."
            activity.lifecycleScope.launch {
                when (val res = app.supabaseClient.signIn(email, pwd)) {
                    is ApiResult.Ok -> {
                        app.turboEngine.warmAllAsync()
                        Toast.makeText(activity, "Welcome back, ${res.value.displayName}!", Toast.LENGTH_SHORT).show()
                        dialog.dismiss()
                        onAuthenticated?.invoke()
                    }
                    is ApiResult.Err -> {
                        b.btnModalEmailSignIn.isEnabled = true
                        b.btnModalEmailSignIn.text = "Sign In"
                        b.txtModalAuthError.visibility = View.VISIBLE
                        b.txtModalAuthError.text = res.message
                    }
                }
            }
        }

        b.btnModalEmailSignIn.setOnClickListener { submitEmailLogin() }
        b.edtModalPassword.setOnEditorActionListener { _, actionId, _ ->
            if (actionId == EditorInfo.IME_ACTION_DONE) {
                submitEmailLogin()
                true
            } else false
        }

        b.btnModalEmailSignUp.setOnClickListener {
            val email = b.edtModalEmail.text.toString().trim()
            val pwd = b.edtModalPassword.text.toString()
            if (email.isBlank() || pwd.length < 6) {
                b.txtModalAuthError.visibility = View.VISIBLE
                b.txtModalAuthError.text = "Enter a valid email and at least a 6-character password."
                return@setOnClickListener
            }
            b.txtModalAuthError.visibility = View.GONE
            b.btnModalEmailSignUp.isEnabled = false
            activity.lifecycleScope.launch {
                when (val res = app.supabaseClient.signUp(email, pwd, email.substringBefore('@'))) {
                    is ApiResult.Ok -> {
                        Toast.makeText(activity, res.value, Toast.LENGTH_LONG).show()
                        if (app.supabaseClient.session.value != null) {
                            dialog.dismiss()
                            onAuthenticated?.invoke()
                        }
                    }
                    is ApiResult.Err -> {
                        b.txtModalAuthError.visibility = View.VISIBLE
                        b.txtModalAuthError.text = res.message
                    }
                }
                b.btnModalEmailSignUp.isEnabled = true
            }
        }

        dialog.show()
    }
}
