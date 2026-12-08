package com.phonecloner.app.migration

import android.content.Context
import android.provider.ContactsContract
import java.io.File

/** Exports contacts the user authorized via READ_CONTACTS into a VCF file. */
class ContactsExporter(private val context: Context) {
    fun exportToVcf(): File {
        val out = File(context.cacheDir, "phonecloner-contacts.vcf")
        out.bufferedWriter().use { writer ->
            val cursor = context.contentResolver.query(
                ContactsContract.CommonDataKinds.Phone.CONTENT_URI,
                arrayOf(
                    ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME,
                    ContactsContract.CommonDataKinds.Phone.NUMBER,
                ),
                null,
                null,
                ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME + " ASC",
            ) ?: return out

            cursor.use {
                val nameIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.DISPLAY_NAME)
                val numberIdx = it.getColumnIndex(ContactsContract.CommonDataKinds.Phone.NUMBER)
                while (it.moveToNext()) {
                    val name = it.getString(nameIdx) ?: continue
                    val number = it.getString(numberIdx) ?: continue
                    writer.appendLine("BEGIN:VCARD")
                    writer.appendLine("VERSION:3.0")
                    writer.appendLine("FN:${escape(name)}")
                    writer.appendLine("TEL;TYPE=CELL:${escape(number)}")
                    writer.appendLine("END:VCARD")
                }
            }
        }
        return out
    }

    private fun escape(value: String): String = value.replace("\n", "\\n").replace(",", "\\,")
}
