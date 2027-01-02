try
    set selectedFolder to choose folder with prompt "Choose one week's local copies or a saved weekly review"
    return POSIX path of selectedFolder
on error number -128
    return ""
end try
