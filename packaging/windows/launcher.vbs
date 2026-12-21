' BTC Times Gate launcher: starts the app in the background (if it isn't running yet)
' and opens it in the browser.   wscript launcher.vbs [/background]
Option Explicit
Dim sh, fso, dir, data, background, i
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
data = dir & "\data"
background = WScript.Arguments.Count > 0

Function IsUp()
  Dim http
  IsUp = False
  On Error Resume Next
  Set http = CreateObject("MSXML2.ServerXMLHTTP.6.0")
  http.setTimeouts 1000, 1000, 1000, 1000
  http.open "GET", "http://127.0.0.1:8080/healthz", False
  http.send
  If Err.Number = 0 Then IsUp = (http.status = 200 And http.responseText = "ok")
  On Error GoTo 0
End Function

If Not IsUp() Then
  If Not fso.FolderExists(data) Then fso.CreateFolder data
  sh.CurrentDirectory = dir
  sh.Environment("Process")("DATA_DIR") = data
  sh.Run "cmd /c """"" & dir & "\node\node.exe"" """ & dir & "\app\src\server.js"" > """ & data & "\log.txt"" 2>&1""", 0, False
  For i = 1 To 40
    WScript.Sleep 500
    If IsUp() Then Exit For
  Next
End If

' /start goes to the setup page until a Divoom is configured, then to the live view
If Not background Then sh.Run "http://localhost:8080/start"
