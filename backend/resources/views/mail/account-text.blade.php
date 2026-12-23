GYM UP

{{ $heading }}

{{ $instructions }}

@if(isset($verificationCode))
{{ $verificationCode }}
@else
{{ $resetUrl }}
@endif

{{ $expiry }}

{{ $safety }}
