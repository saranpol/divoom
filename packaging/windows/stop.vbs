' Stops BTC Times Gate (the node.exe running from this folder).   wscript stop.vbs [/quiet]
Option Explicit
Dim sh, fso, dir, wmi, p, n
Set sh = CreateObject("WScript.Shell")
Set fso = CreateObject("Scripting.FileSystemObject")
dir = LCase(fso.GetParentFolderName(WScript.ScriptFullName))
Set wmi = GetObject("winmgmts:\\.\root\cimv2")
n = 0
For Each p In wmi.ExecQuery("SELECT ProcessId, CommandLine FROM Win32_Process WHERE Name = 'node.exe'")
  If Not IsNull(p.CommandLine) Then
    If InStr(LCase(p.CommandLine), dir) > 0 Then p.Terminate : n = n + 1
  End If
Next
If WScript.Arguments.Count = 0 Then
  If n > 0 Then MsgBox "BTC Times Gate stopped.", 64, "BTC Times Gate" Else MsgBox "BTC Times Gate was not running.", 64, "BTC Times Gate"
End If
