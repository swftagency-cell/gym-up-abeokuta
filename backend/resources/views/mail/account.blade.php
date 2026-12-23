<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>{{ $heading }}</title>
<style>
@media only screen and (max-width:480px){
  .frame {padding:12px!important}
  .pad {padding:26px 22px!important}
  .headline {font-size:30px!important}
  .digits {font-size:33px!important;letter-spacing:5px!important}
}
</style>
</head>
<body style="margin:0;padding:0;background:#f4f4f0;color:#191a18;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">{{ $preview }}</div>
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0">
<tr><td align="center" class="frame" style="padding:36px 16px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="max-width:540px;background:#ffffff;border-radius:24px">
<tr><td class="pad" style="padding:38px 40px">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0"><tr>
<td style="font:bold italic 22px Arial,sans-serif;letter-spacing:-1px"><span style="font:900 italic 28px Arial,sans-serif;letter-spacing:-2px;color:#f45116">///</span>&nbsp; GYM UP</td>
<td align="right" style="font:bold 10px Arial,sans-serif;letter-spacing:1.6px;color:#666960">ACCOUNT</td>
</tr></table>
<h1 class="headline" style="margin:44px 0 14px;font-size:36px;line-height:1.1;letter-spacing:-1.6px;color:#191a18">{{ $heading }}<span style="color:#f45116">.</span></h1>
<p style="margin:0 0 24px;font-size:16px;line-height:25px;color:#52554e">{{ $instructions }}</p>
@if(isset($verificationCode))
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
<tr><td align="center" class="digits" style="background:#f5f5f1;border-radius:16px;font:bold 40px/1.25 'Courier New',monospace;letter-spacing:9px;padding:21px 8px;color:#191a18">{{ $verificationCode }}</td></tr></table>
@else
<table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr><td bgcolor="#191a18" style="border-radius:28px">
<a href="{{ $resetUrl }}" style="display:inline-block;background:#191a18;border:1px solid #191a18;border-radius:28px;padding:16px 25px;font-size:16px;font-weight:bold;color:#ffffff;text-decoration:none">Reset password&nbsp; &#8599;</a>
</td></tr></table>
@endif
<p style="margin:18px 0 30px;font-size:14px;line-height:21px;color:#51544f">{{ $expiry }}</p>
@if(isset($resetUrl))
<p style="font-size:13px;line-height:20px;color:#575953">If the button doesn’t open, copy this link into your browser.</p>
<p style="font-size:12px;line-height:19px;word-break:break-all;overflow-wrap:anywhere"><a href="{{ $resetUrl }}" style="color:#a83810;text-decoration:underline;word-break:break-all">{{ $resetUrl }}</a></p>
@endif
<p style="border-top:1px solid #e5e6df;padding-top:22px;margin:24px 0 0;font-size:13px;line-height:21px;color:#61645d">{{ $safety }}</p>
</td></tr></table>
<p style="margin:20px 0 0;font-size:12px;color:#676a64">Gym Up &nbsp; &#183; &nbsp; Account security</p>
</td></tr></table></body></html>
